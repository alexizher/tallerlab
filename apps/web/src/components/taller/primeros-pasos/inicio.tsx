'use client';

import {
  type PasoTaller,
  PASOS_TALLER,
  type PrimerosPasos as Pasos,
  primerosPasos,
} from '@tallerlab/contracts';
import { Check } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { textoError } from '@/components/configuracion/campo';
import { DURACION_PASO, NOMBRE_PASO, pasoActual, siguientePaso } from '@/lib/primeros-pasos';
import { useSesion } from '@/lib/sesion';
import { usePrimerosPasos } from '@/lib/use-primeros-pasos';
import { cn } from '@/lib/utils';
import { CompartirReservas } from './compartir-reservas';
import {
  type EnlaceListo,
  PasoEnlace,
  PasoEquipo,
  PasoHorario,
  PasoPago,
  PasoServicios,
  PasoVehiculo,
} from './pasos';
import { ACCION, SECUNDARIA, Tarjeta } from './tarjeta';

/** Lo primero que ve la administración de un taller nuevo: una pregunta y un botón a la vez. */
export function PrimerosPasos() {
  const { pasos, cargando, pendientes } = usePrimerosPasos();
  const [escogido, setEscogido] = useState<PasoTaller | null>(null);
  const [enlace, setEnlace] = useState<EnlaceListo | null>(null);

  if (cargando) return <p className="text-muted-foreground">Cargando…</p>;
  if (!pasos)
    return (
      <p>
        Esta lista no está disponible ahora.{' '}
        <Link href="/taller" className="text-primary underline underline-offset-4">
          Ir a mis órdenes
        </Link>
      </p>
    );

  const actual = pasoActual(pendientes, escogido);
  const luego =
    actual && pendientes.length > 1 ? (
      <button
        type="button"
        className={SECUNDARIA}
        onClick={() => setEscogido(siguientePaso(pendientes, actual))}
      >
        Ahora no
      </button>
    ) : null;

  return (
    <div className="mx-auto grid w-full max-w-5xl items-start gap-3 lg:grid-cols-2 lg:gap-6">
      <div className="flex min-w-0 flex-col gap-3">
        {actual === 'MOTO' && <PasoVehiculo luego={luego} />}
        {actual === 'ENLACE' && (
          <PasoEnlace luego={luego} vehiculo={pasos.vehiculo} alGenerar={setEnlace} />
        )}
        {actual === 'HORARIO' && <PasoHorario luego={luego} />}
        {actual === 'SERVICIOS' && <PasoServicios luego={luego} />}
        {actual === 'PAGO' && <PasoPago luego={luego} />}
        {actual === 'EQUIPO' && <PasoEquipo />}
        {actual === null && (
          <Tarjeta
            titulo="Tu taller está listo"
            texto="Esta lista ya no vuelve a salir. Lo demás está en Configuración."
            className="bg-estado-listo"
          >
            <Link href="/taller" className={ACCION}>
              Ir a mis órdenes
            </Link>
          </Tarjeta>
        )}
        {enlace && <EnlaceCreado enlace={enlace} />}
        {pasos.hechos.includes('HORARIO') ? (
          <CompartirReservas />
        ) : (
          <p className="rounded-2xl bg-card p-4">
            <span className="font-medium">Tus clientes todavía no pueden reservar.</span> Se activa
            con el horario y los puestos.
          </p>
        )}
      </div>
      <Lista pasos={pasos} actual={actual} alEscoger={setEscogido} pendientes={pendientes} />
    </div>
  );
}

function EnlaceCreado({ enlace: { placa, url } }: { readonly enlace: EnlaceListo }) {
  return (
    <label className="flex flex-col gap-1.5 rounded-2xl bg-card p-4">
      <span className="font-medium">Enlace de {placa}, por si necesitas copiarlo</span>
      <input
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        className="min-h-11 w-full min-w-0 rounded-lg border bg-background px-3 text-base"
      />
    </label>
  );
}

interface ListaProps {
  readonly pasos: Pasos;
  readonly actual: PasoTaller | null;
  readonly pendientes: readonly PasoTaller[];
  readonly alEscoger: (paso: PasoTaller) => void;
}

function Lista({ pasos, actual, pendientes, alEscoger }: ListaProps) {
  const { api } = useSesion();
  const [error, setError] = useState<string | null>(null);
  const listos = PASOS_TALLER.length - pendientes.length;

  function ocultar() {
    api('/configuracion/primeros-pasos/omitir', primerosPasos, {
      metodo: 'POST',
      cuerpo: { pasos: pendientes },
    }).then(
      () => setError(null),
      (e: unknown) => setError(textoError(e)),
    );
  }

  return (
    <section aria-labelledby="titulo-lista" className="min-w-0 overflow-hidden rounded-2xl bg-card">
      <div className="flex flex-col gap-2 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id="titulo-lista" className="text-lg font-medium">
            Deja listo tu taller
          </h2>
          <span className="text-muted-foreground tabular-nums">
            {listos} de {PASOS_TALLER.length}
          </span>
        </div>
        <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-secondary">
          <div
            className="h-full bg-estado-listo"
            style={{ width: `${(listos / PASOS_TALLER.length) * 100}%` }}
          />
        </div>
      </div>
      <ol>
        {PASOS_TALLER.map((paso, i) => {
          const hecho = pasos.hechos.includes(paso);
          const omitido = pasos.omitidos.includes(paso);
          return (
            <li key={paso} className="border-t">
              <button
                type="button"
                disabled={hecho || omitido}
                aria-current={paso === actual ? 'step' : undefined}
                onClick={() => {
                  alEscoger(paso);
                  // En el celular la tarjeta queda arriba, fuera de la vista.
                  window.scrollTo({ top: 0 });
                }}
                className={cn(
                  'flex min-h-14 w-full items-center gap-3 px-4 text-left text-lg focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary',
                  paso === actual && 'bg-accent font-medium',
                )}
              >
                <span
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-base font-medium',
                    paso === actual && 'bg-primary text-primary-foreground',
                    hecho && 'bg-estado-listo text-white',
                  )}
                >
                  {hecho ? <Check aria-hidden className="size-5" strokeWidth={3} /> : i + 1}
                </span>
                <span className="min-w-0 flex-1">{NOMBRE_PASO[paso]}</span>
                <span className="shrink-0 text-sm font-normal text-muted-foreground">
                  {hecho ? 'Listo' : omitido ? 'No aplica' : DURACION_PASO[paso]}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {pendientes.length > 0 && (
        <button
          type="button"
          onClick={ocultar}
          className="min-h-12 w-full border-t px-4 text-muted-foreground hover:text-foreground"
        >
          No mostrar más esta lista
        </button>
      )}
      {error && (
        <p role="alert" className="px-4 pb-3 text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
