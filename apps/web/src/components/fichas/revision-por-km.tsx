'use client';

import type { FichaTecnica } from '@tallerlab/contracts';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { porKilometraje } from './agrupar';
import { Origenes } from './dato-grande';
import { esTabla, revisionQueToca } from './revisiones';
import { trabajosDeRevision } from './vista';

const enKm = (km: number) => km.toLocaleString('es-CO');

/** Un botón por revisión de la tabla. Con el kilometraje de la moto abre en la que le toca. */
export function RevisionPorKm({
  mantenimiento,
  km,
  unicoManual,
}: {
  readonly mantenimiento: FichaTecnica['mantenimiento'];
  readonly km?: number;
  readonly unicoManual: boolean;
}) {
  const revisiones = porKilometraje(mantenimiento);
  const tabla = esTabla(mantenimiento);
  const leToca = km === undefined ? null : (revisionQueToca(mantenimiento, km)?.[0] ?? null);
  const [elegido, setElegido] = useState<number | null>(null);
  const [actual, tareas] =
    revisiones.find(([cada]) => cada === (elegido ?? leToca)) ?? revisiones[0] ?? [];

  if (actual === undefined || !tareas) {
    return (
      <p className="rounded-xl bg-card p-4">
        La ficha de este modelo no trae la tabla de revisiones por kilometraje.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-4 rounded-xl bg-card p-4">
      <div role="group" aria-label="Kilometraje" className="grid grid-cols-4 gap-1.5">
        {revisiones.map(([cada]) => (
          <button
            key={cada}
            type="button"
            aria-pressed={cada === actual}
            onClick={() => setElegido(cada)}
            className="min-h-14 rounded-lg bg-muted font-heading text-2xl font-medium active:bg-accent aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          >
            {enKm(cada)}
          </button>
        ))}
      </div>
      {!tabla && (
        <p className="font-medium">
          {km !== undefined && `Entró con ${enKm(km)} km. `}
          Este manual dice cada cuánto se hace cada trabajo: mira también los kilometrajes menores.
        </p>
      )}
      {tabla && km !== undefined && (
        <p className="text-muted-foreground">
          {leToca
            ? `Entró con ${enKm(km)} km: le corresponde la de ${enKm(leToca)}. Confirma con el cliente si ya se la hicieron.`
            : `Entró con ${enKm(km)} km: la tabla del manual no trae una revisión para ese kilometraje.`}
        </p>
      )}
      {trabajosDeRevision(tareas).map(({ titulo, trabajos }) => {
        const cambia = titulo === 'Se cambia';
        return (
          <section key={titulo} className={cn(cambia && 'rounded-lg bg-accent px-4 py-3')}>
            <h3 className={cn('font-semibold', cambia ? 'text-primary' : 'text-muted-foreground')}>
              {titulo}
              {cambia && tabla && ` a los ${enKm(actual)} km`}
            </h3>
            <ul className={cn(!cambia && 'grid grid-cols-2 gap-x-4')}>
              {trabajos.map(({ texto, nota }) => (
                <li
                  key={texto}
                  className={cn(
                    cambia ? 'font-heading text-2xl leading-tight font-medium' : 'py-0.5 text-lg/6',
                    nota && 'col-span-2',
                  )}
                >
                  {texto}
                  {nota && (
                    <span className="block font-sans text-sm font-normal text-muted-foreground">
                      {nota}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <Origenes datos={tareas} unicoManual={unicoManual} className="text-left" />
    </div>
  );
}
