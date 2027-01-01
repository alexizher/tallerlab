'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import { Origen, Valor } from './dato-grande';
import { LIENZO_MOTO, PUNTOS_MOTO } from './moto-3d';
import type { Punto, TorquesDePunto } from './puntos-de-apriete';
import { numeroYUnidad, partirValor } from './vista';

/** Botones encima y debajo de la moto, cada uno en la columna que menos cruza las líneas. */
const COLUMNAS = 5;
const ARRIBA: readonly (Punto | null)[] = [null, 'bujia', 'culata', null, null];
const ABAJO: readonly Punto[] = ['ejeDelantero', 'volante', 'drenaje', 'corona', 'ejeTrasero'];

const NOMBRES: Readonly<Record<Punto, string>> = {
  bujia: 'Bujía',
  culata: 'Culata',
  ejeDelantero: 'Eje del.',
  volante: 'Volante',
  drenaje: 'Drenaje',
  corona: 'Corona',
  ejeTrasero: 'Eje tras.',
};

const centroColumna = (i: number) => ((i + 0.5) * LIENZO_MOTO.ancho) / COLUMNAS;

/** Un rango se parte en dos renglones para que quepa sin achicar las cifras. */
function CifraDeBoton({ torques }: Pick<TorquesDePunto, 'torques'>) {
  const [torque, otro] = torques;
  const { numero, unidad } = numeroYUnidad(partirValor(torque?.valor ?? '').principal);
  if (otro || !unidad) {
    return <span className="font-heading text-lg leading-tight font-medium">Ver</span>;
  }
  const [desde, hasta] = numero.split(/\s*[-a]\s*/);
  return (
    <>
      <span
        className={cn(
          'font-heading leading-none font-medium',
          hasta ? 'text-xl md:text-2xl' : 'text-3xl md:text-4xl',
        )}
      >
        {hasta ? (
          <>
            {desde} a<br />
            {hasta}
          </>
        ) : (
          numero
        )}
      </span>
      <span className="text-xs leading-none">{unidad}</span>
    </>
  );
}

function Linea({
  punto,
  columna,
  desdeArriba,
  activa,
}: {
  readonly punto: Punto;
  readonly columna: number;
  readonly desdeArriba: boolean;
  readonly activa: boolean;
}) {
  const { x, y } = PUNTOS_MOTO[punto];
  return (
    <g className={activa ? 'fill-white stroke-white' : 'fill-sidebar-ring stroke-sidebar-ring'}>
      <path
        d={`M${centroColumna(columna)} ${desdeArriba ? 0 : LIENZO_MOTO.alto}L${x} ${y}`}
        strokeWidth={2}
      />
      <circle cx={x} cy={y} r={5} className="stroke-grafito" strokeWidth={2} />
    </g>
  );
}

/** La moto con sus puntos de apriete: el valor se ve sin tocar; al tocarlo se ilumina la pieza. */
export function MapaTorques({
  puntos,
  unicoManual,
}: {
  readonly puntos: readonly TorquesDePunto[];
  readonly unicoManual: boolean;
}) {
  // Empieza por el último, el eje trasero si la ficha lo trae: es el que más se afloja.
  const [elegido, setElegido] = useState<Punto | undefined>(puntos.at(-1)?.punto);
  const activo = puntos.find((p) => p.punto === elegido);
  const dePunto = (punto: Punto | null) => puntos.find((p) => p.punto === punto);

  const fila = (columnas: readonly (Punto | null)[]) =>
    columnas.some(dePunto) && (
      <div className="grid grid-cols-5 gap-1">
        {columnas.map((punto, i) => {
          const datos = dePunto(punto);
          return datos ? (
            <button
              key={datos.punto}
              type="button"
              aria-pressed={datos.punto === elegido}
              onClick={() => setElegido(datos.punto)}
              className="flex min-h-21 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg py-2 bg-sidebar-accent text-white active:bg-sidebar-ring aria-pressed:bg-white aria-pressed:text-grafito"
            >
              <span className="text-[0.8rem] leading-tight whitespace-nowrap md:text-base">
                {NOMBRES[datos.punto]}
              </span>
              <CifraDeBoton torques={datos.torques} />
            </button>
          ) : (
            <span key={`vacia ${i}`} />
          );
        })}
      </div>
    );

  return (
    <section aria-label="Torques sobre la moto" className="overflow-hidden rounded-xl bg-accent">
      <div className="bg-grafito p-2 text-white">
        {fila(ARRIBA)}
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element -- SVG propio: no hay nada que optimizar */}
          <img
            src="/dibujos/moto.svg"
            alt=""
            width={LIENZO_MOTO.ancho}
            height={LIENZO_MOTO.alto}
            className="h-auto w-full"
          />
          <svg
            aria-hidden
            viewBox={`0 0 ${LIENZO_MOTO.ancho} ${LIENZO_MOTO.alto}`}
            className="pointer-events-none absolute inset-0 size-full"
          >
            {elegido && <use href={`/dibujos/moto-piezas.svg#${elegido}`} />}
            {[ARRIBA, ABAJO].flatMap((columnas) =>
              columnas.map(
                (punto, columna) =>
                  punto &&
                  dePunto(punto) && (
                    <Linea
                      key={punto}
                      punto={punto}
                      columna={columna}
                      desdeArriba={columnas === ARRIBA}
                      activa={punto === elegido}
                    />
                  ),
              ),
            )}
          </svg>
        </div>
        {fila(ABAJO)}
      </div>
      <ul aria-live="polite" className="divide-y divide-border bg-accent text-foreground">
        {activo?.torques.map((t) => (
          <li
            key={`${t.pieza} ${t.valor}`}
            className="flex min-h-20 items-center justify-between gap-4 px-4 py-2"
          >
            <span className="text-lg leading-tight font-medium">
              {t.pieza}
              <span className="block text-sm font-normal text-muted-foreground">
                <Origen fuente={t.fuente} unicoManual={unicoManual} />
                {t.nota && ` · ${t.nota}`}
              </span>
            </span>
            <span className="max-w-[55%] text-right">
              <Valor valor={t.valor} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
