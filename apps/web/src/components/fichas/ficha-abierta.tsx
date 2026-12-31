'use client';

import { type FichaTecnica, fichaTecnica, idFicha, resumenOrden } from '@tallerlab/contracts';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { useSesion } from '@/lib/sesion';
import { cn } from '@/lib/utils';
import { VistaFicha } from './ficha-tecnica';
import { direccionDeFicha, type UbicacionFicha } from './ubicacion';
import { usePantallaEncendida } from './use-pantalla-encendida';

interface Cargada {
  readonly fichas: readonly FichaTecnica[];
  readonly km?: number;
}

type Api = ReturnType<typeof useSesion>['api'];

async function cargar(api: Api, orden?: string, ficha?: string): Promise<Cargada> {
  if (orden) {
    const { motoId, kmIngreso } = await api(`/ordenes/${orden}`, resumenOrden);
    const fichas = await api(`/catalogos/fichas/moto?motoId=${motoId}`, z.array(fichaTecnica));
    return { fichas, km: kmIngreso };
  }
  return { fichas: ficha ? [await api(`/catalogos/fichas/${ficha}`, fichaTecnica)] : [] };
}

/** Ficha de un modelo o de la moto de una orden, según la dirección de la página. */
export function FichaAbierta({
  ubicacion,
  alCambiar,
}: {
  readonly ubicacion: UbicacionFicha;
  readonly alCambiar: (destino: UbicacionFicha) => void;
}) {
  const { api } = useSesion();
  const { orden, vista } = ubicacion;
  // Desde una orden se cargan juntas las fichas posibles: cambiar entre ellas no vuelve a pedir.
  const pedida = orden ? undefined : ubicacion.ficha;
  const [cargada, setCargada] = useState<Cargada | null>(null);
  const [error, setError] = useState(false);
  usePantallaEncendida();

  useEffect(() => {
    let vigente = true;
    cargar(api, orden, pedida).then(
      (c) => vigente && setCargada(c),
      () => vigente && setError(true),
    );
    return () => {
      vigente = false;
    };
  }, [api, orden, pedida]);

  const ficha =
    cargada?.fichas.find((f) => idFicha(f) === ubicacion.ficha) ?? cargada?.fichas[0] ?? null;

  const volver = (
    <Link
      href={orden ? `/taller/ordenes/${orden}` : direccionDeFicha({})}
      className={cn(
        '-ml-2 flex min-h-12 shrink-0 items-center gap-1.5 rounded-md px-2 font-medium text-primary',
        !ficha && 'self-start',
      )}
    >
      <ArrowLeft aria-hidden className="size-7 md:size-5" />
      <span className={cn(ficha && 'max-md:sr-only')}>
        {orden ? 'Volver a la orden' : 'Todas las fichas'}
      </span>
    </Link>
  );

  return (
    <div className="flex flex-col gap-3 max-md:-mt-2">
      {!ficha && volver}
      {error && (
        <p role="alert" className="text-destructive">
          No se pudo abrir la ficha. Revisa la conexión y vuelve a intentarlo.
        </p>
      )}
      {!error && !cargada && <p className="text-muted-foreground">Cargando…</p>}
      {cargada && !ficha && (
        <p>
          No hay ficha técnica de este modelo.{' '}
          <Link href={direccionDeFicha({})} className="underline">
            Buscar otra
          </Link>
        </p>
      )}
      {cargada && cargada.fichas.length > 1 && (
        <div role="group" aria-label="Fichas de este modelo" className="flex flex-wrap gap-2">
          {cargada.fichas.map((f) => (
            <button
              key={idFicha(f)}
              type="button"
              aria-pressed={f === ficha}
              onClick={() => alCambiar({ ...ubicacion, ficha: idFicha(f) })}
              className="min-h-11 rounded-lg bg-card px-3 font-medium aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {f.modelo}
            </button>
          ))}
        </div>
      )}
      {ficha && (
        <VistaFicha
          ficha={ficha}
          vista={vista}
          volver={volver}
          alCambiarVista={(nueva) => {
            // Cada parte se lee desde arriba, aunque la anterior estuviera a medio bajar.
            window.scrollTo(0, 0);
            alCambiar({ ...ubicacion, vista: nueva });
          }}
          {...(cargada?.km !== undefined && { km: cargada.km })}
        />
      )}
    </div>
  );
}
