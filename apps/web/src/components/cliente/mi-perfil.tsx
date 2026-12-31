'use client';

import { AvisosTelegram } from '@/components/avisos-telegram';

import { FotosDeRepuesto } from '@/components/instalacion/fotos-de-repuesto';
import { ProcedenciaPieza } from '@/components/propuestas/procedencia-pieza';

import {
  type AvisosCliente,
  historialCliente,
  type HistorialCliente,
  perfilCliente,
  type PerfilCliente,
} from '@tallerlab/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { InstalarApp } from './instalar-app';
import { fechaDe, formatoDia } from '@/lib/fechas';
import { formatoPesos } from '@/lib/formato';
import { useSesion } from '@/lib/sesion';

const CANALES: readonly { campo: keyof AvisosCliente; texto: string }[] = [
  { campo: 'correo', texto: 'Correo' },
  { campo: 'push', texto: 'En el celular' },
  { campo: 'whatsapp', texto: 'WhatsApp' },
];

export function MiPerfil() {
  const { api, archivo } = useSesion();
  const [perfil, setPerfil] = useState<PerfilCliente | null>(null);
  const [historial, setHistorial] = useState<HistorialCliente | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      api('/clientes/yo', perfilCliente),
      api('/clientes/yo/historial', historialCliente),
    ]).then(
      ([p, h]) => {
        setPerfil(p);
        setHistorial(h);
      },
      () => setError('No se pudo cargar tu perfil.'),
    );
  }, [api]);

  async function cambiar(accion: () => Promise<PerfilCliente>) {
    try {
      setPerfil(await accion());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
    }
  }

  async function descargar() {
    try {
      const url = URL.createObjectURL(await archivo('/clientes/yo/exportar'));
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = 'mis-datos-tallerlab.json';
      enlace.click();
      URL.revokeObjectURL(url);
    } catch {
      setError('No se pudieron descargar tus datos.');
    }
  }

  if (!perfil || !historial) {
    return error ? <p role="alert">{error}</p> : <p className="text-muted-foreground">Cargando…</p>;
  }

  return (
    <div className="grid min-w-0 gap-8 lg:grid-cols-2">
      <div className="flex items-center justify-between gap-3 lg:col-span-2">
        <h1 className="font-heading text-3xl font-semibold">Mi perfil</h1>
        <Link href="/mi-moto" className={buttonVariants({ variant: 'outline' })}>
          Volver
        </Link>
      </div>

      <InstalarApp />

      <section className="flex flex-col gap-3 rounded-xl bg-card p-5">
        <h2 className="font-heading text-xl font-semibold">Garantías vigentes</h2>
        {historial.garantiasVigentes.length === 0 && (
          <p className="text-muted-foreground">No tienes garantías vigentes.</p>
        )}
        <ul className="flex flex-col gap-2">
          {historial.garantiasVigentes.map((g) => (
            <li key={g.repuestoInstaladoId}>
              <span className="block font-medium">
                {g.repuesto} ({g.placa})
              </span>
              <span className="block text-sm text-muted-foreground">
                Hasta {formatoDia(g.hasta)}, faltan {g.diasRestantes} días
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3 rounded-xl bg-card p-5">
        <h2 className="font-heading text-xl font-semibold">Repuestos instalados</h2>
        {historial.repuestosInstalados.length === 0 && (
          <p className="text-muted-foreground">Todavía no hay repuestos instalados.</p>
        )}
        <ul className="flex flex-col gap-2">
          {historial.repuestosInstalados.map((r) => (
            <li key={r.id}>
              <span className="block font-medium">
                {r.nombre} ({r.placa})
              </span>
              <span className="block text-sm text-muted-foreground">
                Instalado el {formatoDia(fechaDe(r.instaladoEn))} a los {r.kmInstalacion} km
              </span>
              <ProcedenciaPieza pieza={r} />
              {!r.reemplazadoEn && r.proximoCambio && <p className="text-sm">{r.proximoCambio}</p>}
              {r.instalacion && <FotosDeRepuesto repuesto={r.instalacion} />}
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3 rounded-xl bg-card p-5">
        <h2 className="font-heading text-xl font-semibold">Historial de órdenes</h2>
        {historial.ordenes.length === 0 && (
          <p className="text-muted-foreground">Todavía no tienes órdenes.</p>
        )}
        <ul className="flex flex-col gap-2">
          {historial.ordenes.map((o) => (
            <li key={o.id}>
              <Link href={`/mi-moto/orden/${o.id}`} className="block font-medium underline">
                Orden {o.numero} ({o.placa})
              </Link>
              <span className="block text-sm text-muted-foreground">
                {formatoDia(fechaDe(o.creadaEn))}, {formatoPesos(o.total)}
              </span>
              {o.sinCalificar && (
                <Link href={`/mi-moto/orden/${o.id}`} className="text-sm text-primary underline">
                  Calificar el servicio (opcional)
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3 rounded-xl bg-card p-5">
        <h2 className="font-heading text-xl font-semibold">Por dónde te avisamos</h2>
        {CANALES.map(({ campo, texto }) => (
          <label key={campo} className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={perfil.avisos[campo]}
              onChange={(e) =>
                void cambiar(() =>
                  api('/clientes/yo/avisos', perfilCliente, {
                    metodo: 'PATCH',
                    cuerpo: { ...perfil.avisos, [campo]: e.target.checked },
                  }),
                )
              }
            />
            {texto}
          </label>
        ))}
      </section>

      <AvisosTelegram />

      <section className="flex flex-col items-start gap-3 rounded-xl bg-card p-5">
        <h2 className="font-heading text-xl font-semibold">Tus datos</h2>
        <Button variant="outline" onClick={() => void descargar()}>
          Descargar mis datos
        </Button>
        {perfil.borradoSolicitadoEn ? (
          <p>
            Pediste borrar tus datos el {formatoDia(fechaDe(perfil.borradoSolicitadoEn))}. El taller
            revisará tu solicitud.
          </p>
        ) : confirmando ? (
          <div className="flex flex-col items-start gap-2">
            <p>El taller revisará tu solicitud. ¿Quieres pedir que borremos tus datos?</p>
            <Button
              variant="destructive"
              onClick={() =>
                void cambiar(() =>
                  api('/clientes/yo/solicitar-borrado', perfilCliente, { metodo: 'POST' }),
                )
              }
            >
              Sí, pedir el borrado
            </Button>
          </div>
        ) : (
          <Button variant="ghost" onClick={() => setConfirmando(true)}>
            Pedir que borren mis datos
          </Button>
        )}
      </section>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
