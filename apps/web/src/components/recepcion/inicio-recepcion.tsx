'use client';

import {
  ejemploPlaca,
  moto as esquemaMoto,
  motoEncontrada,
  type MotoEncontrada,
  type PaqueteServicio,
  paqueteServicio,
  type Reserva,
  reserva,
} from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Placa } from '@/components/placa';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatoHora, hoyColombia } from '@/lib/fechas';
import { ErrorApi } from '@/lib/api';
import { useSesion } from '@/lib/sesion';
import { useTaller } from '@/lib/taller';
import { FormularioRecepcion, type MotoRecepcion } from './formulario-recepcion';
import { MotoNueva } from './moto-nueva';

type Seleccion =
  | { tipo: 'reserva'; moto: MotoRecepcion; reserva: Reserva }
  | { tipo: 'sin-reserva'; moto: MotoRecepcion; paquete: PaqueteServicio }
  | { tipo: 'falla'; moto: MotoRecepcion };

export function InicioRecepcion() {
  const vehiculos = useTaller()?.vehiculos ?? 'AMBOS';
  const { api } = useSesion();
  const [reservas, setReservas] = useState<readonly Reserva[] | null>(null);
  const [paquetes, setPaquetes] = useState<readonly PaqueteServicio[]>([]);
  const [encontrada, setEncontrada] = useState<MotoEncontrada | null>(null);
  const [seleccion, setSeleccion] = useState<Seleccion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sinRegistro, setSinRegistro] = useState<string | null>(null);

  useEffect(() => {
    const hoy = hoyColombia();
    Promise.all([
      api(`/reservas?desde=${hoy}&hasta=${hoy}`, z.array(reserva)),
      api('/paquetes', z.array(paqueteServicio)),
    ]).then(
      ([r, p]) => {
        setReservas(r.filter((x) => x.estado === 'ACTIVA'));
        setPaquetes(p.filter((x) => x.activo));
      },
      () => setError('No se pudieron cargar las reservas de hoy.'),
    );
  }, [api]);

  async function desdeReserva(r: Reserva) {
    try {
      const m = await api(`/motos/${r.motoId}`, esquemaMoto);
      setSeleccion({
        tipo: 'reserva',
        reserva: r,
        moto: {
          id: m.id,
          placa: m.placa,
          kmActual: m.kmActual,
          motor: m.motor,
          descripcion: `${m.marca} ${m.modelo}`,
        },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo abrir la reserva');
    }
  }

  async function buscar(formulario: FormData) {
    setEncontrada(null);
    setSinRegistro(null);
    const placa = String(formulario.get('placa')).trim();
    try {
      setEncontrada(await api(`/motos/buscar?placa=${encodeURIComponent(placa)}`, motoEncontrada));
      setError(null);
    } catch (e) {
      if (e instanceof ErrorApi && e.status === 404) {
        setSinRegistro(placa);
        setError(null);
        return;
      }
      setError(e instanceof Error ? e.message : 'No se encontró el vehículo');
    }
  }

  if (seleccion) {
    return (
      <div className="flex flex-col gap-4">
        <button
          type="button"
          onClick={() => setSeleccion(null)}
          className="min-h-11 self-start text-sm text-primary underline md:min-h-0"
        >
          Volver a escoger el vehículo
        </button>
        <FormularioRecepcion
          moto={seleccion.moto}
          servicio={
            seleccion.tipo === 'reserva'
              ? seleccion.reserva.paquete
              : seleccion.tipo === 'falla'
                ? 'Reparación por falla'
                : seleccion.paquete.nombre
          }
          {...(seleccion.tipo === 'reserva'
            ? {
                reservaId: seleccion.reserva.id,
                ...(seleccion.reserva.esRevision && {
                  porFalla: true,
                  fallaInicial: seleccion.reserva.motivo ?? '',
                }),
              }
            : seleccion.tipo === 'falla'
              ? { porFalla: true }
              : { paqueteId: seleccion.paquete.id })}
        />
      </div>
    );
  }

  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-2xl font-bold">Reservas de hoy</h2>
        {!reservas ? (
          <p className="text-muted-foreground">Cargando…</p>
        ) : reservas.length === 0 ? (
          <p className="text-muted-foreground">No quedan reservas pendientes hoy.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {reservas.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => void desdeReserva(r)}
                  className="flex w-full items-center gap-4 rounded-lg bg-card p-4 text-left hover:ring-2 hover:ring-primary"
                >
                  <span className="font-heading text-xl font-semibold tabular-nums">
                    {formatoHora(r.inicio)}
                  </span>
                  <Placa placa={r.placa} />
                  <span className="font-medium">{r.paquete}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-2xl font-bold">Llega sin reserva</h2>
        <form action={buscar} className="flex gap-2">
          <Input
            name="placa"
            aria-label="Placa"
            placeholder={ejemploPlaca(vehiculos)}
            required
            autoCapitalize="characters"
            className="h-11 text-lg uppercase"
          />
          <Button type="submit" size="lg" className="h-11">
            Buscar
          </Button>
        </form>
        {encontrada && (
          <div className="flex flex-col gap-3 rounded-lg bg-card p-4">
            <div className="flex items-center gap-3">
              <Placa placa={encontrada.placa} />
              <span>
                {encontrada.marca} {encontrada.modelo}, de {encontrada.cliente}
              </span>
            </div>
            <p className="text-sm font-medium">Servicio</p>
            <Button
              className="self-start"
              onClick={() => setSeleccion({ tipo: 'falla', moto: motoDe(encontrada) })}
            >
              Reparación por falla
            </Button>
            <p className="text-sm text-muted-foreground">
              Para vehículos que llegan con un daño (motor, arranque, eléctrico…). Se diagnostica y
              se cotiza después.
            </p>
            <div className="flex flex-wrap gap-2">
              {paquetes.map((p) => (
                <Button
                  key={p.id}
                  variant="outline"
                  onClick={() =>
                    setSeleccion({ tipo: 'sin-reserva', paquete: p, moto: motoDe(encontrada) })
                  }
                >
                  {p.nombre}
                </Button>
              ))}
            </div>
          </div>
        )}
        {sinRegistro !== null && (
          <MotoNueva
            key={sinRegistro}
            placa={sinRegistro}
            alRegistrar={(m) => {
              setSinRegistro(null);
              setEncontrada(m);
            }}
          />
        )}
        {!encontrada && sinRegistro === null && (
          <p className="text-sm text-muted-foreground">
            Escribe la placa. Si el vehículo no está registrado, lo registras aquí mismo con los
            datos del dueño.
          </p>
        )}
      </section>
      {error && (
        <p role="alert" className="text-destructive lg:col-span-2">
          {error}
        </p>
      )}
    </div>
  );
}

function motoDe(m: MotoEncontrada): MotoRecepcion {
  return {
    id: m.id,
    placa: m.placa,
    kmActual: m.kmActual,
    motor: m.motor,
    descripcion: `${m.marca} ${m.modelo}`,
  };
}
