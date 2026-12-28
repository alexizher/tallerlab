'use client';

import { datosMotor } from '@/lib/vehiculos';
import {
  describirMotor,
  enlaceMoto,
  moto as esquemaMoto,
  type FichaClienteTaller,
} from '@tallerlab/contracts';
import { useState } from 'react';
import { Campo } from '@/components/configuracion/campo';
import { CamposMarcaModelo } from '@/components/moto/campos-marca-modelo';
import { CamposMantenimiento, datosMantenimiento } from '@/components/moto/campos-mantenimiento';
import { CamposVehiculo } from '@/components/moto/campos-vehiculo';
import { Placa } from '@/components/placa';
import { Button, buttonVariants } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';
import { nombreParaMostrar, useTaller } from '@/lib/taller';
import { CambiarDueno } from './cambiar-dueno';

type MotoFicha = FichaClienteTaller['motos'][number];

interface Props {
  readonly clienteId: string;
  readonly telefono: string | null;
  readonly motos: readonly MotoFicha[];
  readonly alCambiar: () => void;
}

const datosMoto = (f: FormData) => ({
  marca: f.get('marca'),
  modelo: f.get('modelo'),
  anio: Number(f.get('anio')),
  ...datosMotor(f),
  kmActual: Number(f.get('km')),
  ...datosMantenimiento(f),
});

export function MotosDelCliente({ clienteId, telefono, motos, alCambiar }: Props) {
  const { api } = useSesion();
  const [nueva, setNueva] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function registrar(f: FormData) {
    try {
      await api(`/clientes/${clienteId}/motos`, esquemaMoto, {
        metodo: 'POST',
        cuerpo: { placa: f.get('placa'), ...datosMoto(f) },
      });
      setError(null);
      setNueva(false);
      alCambiar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el vehículo');
    }
  }

  return (
    <section className="flex flex-col gap-3">
      <h3 className="font-heading text-lg font-semibold">Vehículos</h3>
      {motos.length === 0 && <p className="text-sm">Todavía no tiene vehículos registrados.</p>}
      <ul className="flex flex-col gap-3">
        {motos.map((m) => (
          <MotoConEnlace
            key={m.id}
            moto={m}
            clienteId={clienteId}
            telefono={telefono}
            alCambiar={alCambiar}
          />
        ))}
      </ul>
      {nueva ? (
        <form action={registrar} className="grid gap-3 rounded-xl bg-card p-4 sm:grid-cols-2">
          <CamposVehiculo />
          <CamposUso />
          {error && (
            <p role="alert" className="text-sm text-destructive sm:col-span-2">
              {error}
            </p>
          )}
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit">Guardar vehículo</Button>
            <Button type="button" variant="ghost" onClick={() => setNueva(false)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <Button variant="outline" className="self-start" onClick={() => setNueva(true)}>
          Agregar vehículo
        </Button>
      )}
    </section>
  );
}

function CamposUso({ moto }: { readonly moto?: MotoFicha }) {
  return (
    <>
      <Campo
        etiqueta="Kilometraje"
        name="km"
        type="number"
        inputMode="numeric"
        min={moto?.kmActual ?? 0}
        defaultValue={moto?.kmActual}
        required
      />
      <CamposMantenimiento {...(moto ? { moto } : {})} />
    </>
  );
}

function MotoConEnlace({
  moto,
  clienteId,
  telefono,
  alCambiar,
}: {
  readonly moto: MotoFicha;
  readonly clienteId: string;
  readonly telefono: string | null;
  readonly alCambiar: () => void;
}) {
  const { api } = useSesion();
  const taller = nombreParaMostrar(useTaller());
  const [enlace, setEnlace] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [cambiandoDueno, setCambiandoDueno] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);

  /** El taller no puede volver a ver un enlace ya generado: cada vez sale uno nuevo. */
  async function generarEnlace() {
    try {
      const { token } = await api(`/motos/${moto.id}/enlace`, enlaceMoto, { metodo: 'POST' });
      setEnlace(`${window.location.origin}/m/${token}`);
      setAviso('Enlace nuevo, vale 90 días. El anterior ya no funciona.');
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'No se pudo generar el enlace');
    }
  }

  async function copiar() {
    if (!enlace) return;
    try {
      await navigator.clipboard.writeText(enlace);
      setAviso('Enlace copiado.');
    } catch {
      setAviso('No se pudo copiar; selecciona el enlace y cópialo a mano.');
    }
  }

  async function guardar(f: FormData) {
    try {
      await api(`/motos/${moto.id}`, esquemaMoto, { metodo: 'PATCH', cuerpo: datosMoto(f) });
      setEditando(false);
      setAviso(null);
      alCambiar();
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'No se pudo guardar');
    }
  }

  const mensaje =
    enlace && `Hola, aquí puedes ver cómo va tu vehículo ${moto.placa} en ${taller}: ${enlace}`;
  const whatsapp =
    mensaje &&
    telefono &&
    `https://wa.me/${telefono.replace(/\D/g, '').replace(/^(?!57)/, '57')}?text=${encodeURIComponent(mensaje)}`;

  return (
    <li className="flex flex-col gap-3 rounded-xl bg-card p-4">
      <div className="flex flex-wrap items-center gap-3">
        <Placa placa={moto.placa} />
        <span className="text-sm">
          {moto.marca} {moto.modelo} {moto.anio}, {describirMotor(moto)},{' '}
          {moto.kmActual.toLocaleString('es-CO')} km
        </span>
      </div>
      {editando ? (
        <form action={guardar} className="grid gap-3 sm:grid-cols-2">
          <CamposMarcaModelo placa={moto.placa} moto={moto} />
          <CamposUso moto={moto} />
          <div className="flex gap-2 sm:col-span-2">
            <Button type="submit">Guardar cambios</Button>
            <Button type="button" variant="ghost" onClick={() => setEditando(false)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : cambiandoDueno ? (
        <CambiarDueno
          motoId={moto.id}
          placa={moto.placa}
          duenoActualId={clienteId}
          alTerminar={alCambiar}
          alCancelar={() => setCambiandoDueno(false)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => void generarEnlace()}>
            Generar enlace nuevo
          </Button>
          <Button size="sm" variant="outline" onClick={() => setEditando(true)}>
            Editar datos
          </Button>
          <Button size="sm" variant="outline" onClick={() => setCambiandoDueno(true)}>
            Cambiar dueño
          </Button>
        </div>
      )}
      {enlace && (
        <div className="flex flex-col gap-2">
          <input
            readOnly
            aria-label={`Enlace del vehículo ${moto.placa}`}
            value={enlace}
            onFocus={(e) => e.currentTarget.select()}
            className="min-w-0 rounded-md border bg-background px-3 py-2 text-sm"
          />
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => void copiar()}>
              Copiar
            </Button>
            {whatsapp && (
              <a
                href={whatsapp}
                target="_blank"
                rel="noreferrer"
                className={buttonVariants({ size: 'sm', variant: 'outline' })}
              >
                Enviar por WhatsApp
              </a>
            )}
          </div>
        </div>
      )}
      {aviso && (
        <p role="status" className="text-sm text-muted-foreground">
          {aviso}
        </p>
      )}
    </li>
  );
}
