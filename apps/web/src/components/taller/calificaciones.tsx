'use client';

import { type ResumenCalificaciones, resumenCalificaciones } from '@tallerlab/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Paginacion, usePaginas } from '@/components/paginacion';
import { Placa } from '@/components/placa';
import { formatoDiaCorto, hoyColombia, sumarDias } from '@/lib/fechas';
import { useSesion } from '@/lib/sesion';

const DIAS_POR_DEFECTO = 90;
const campo = 'rounded-md border bg-background px-3 py-2';

const conteo = (n: number) => `${n} ${n === 1 ? 'calificación' : 'calificaciones'}`;
const deCinco = (promedio: number | null) =>
  promedio === null ? 'Sin calificaciones' : `${promedio.toLocaleString('es-CO')} de 5`;
/** El día en Colombia de un instante, en formato AAAA-MM-DD. */
const diaColombia = (instante: string) =>
  new Date(instante).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });

export function PanelCalificaciones() {
  const { api } = useSesion();
  const [desde, setDesde] = useState(() => sumarDias(hoyColombia(), -DIAS_POR_DEFECTO));
  const [hasta, setHasta] = useState(hoyColombia);
  const [resumen, setResumen] = useState<ResumenCalificaciones | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    api(`/calificaciones?${new URLSearchParams({ desde, hasta })}`, resumenCalificaciones).then(
      (r) => {
        if (!vigente) return;
        setResumen(r);
        setError(null);
      },
      (e: unknown) =>
        vigente &&
        setError(e instanceof Error ? e.message : 'No se pudieron cargar las calificaciones.'),
    );
    return () => {
      vigente = false;
    };
  }, [api, desde, hasta]);

  return (
    <section className="flex flex-col gap-6">
      <h1 className="font-heading text-3xl font-bold">Calificaciones</h1>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Desde
          <input
            type="date"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
            className={campo}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Hasta
          <input
            type="date"
            value={hasta}
            onChange={(e) => setHasta(e.target.value)}
            className={campo}
          />
        </label>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!resumen && !error && <p className="text-muted-foreground">Cargando…</p>}
      {resumen && <Resumen resumen={resumen} />}
    </section>
  );
}

function Resumen({ resumen }: { readonly resumen: ResumenCalificaciones }) {
  const { visibles, paginacion } = usePaginas(resumen.comentarios);
  if (resumen.encuestas === 0)
    return <p className="text-muted-foreground">Nadie calificó el servicio en esas fechas.</p>;
  return (
    <>
      <div className="rounded-md border p-4">
        <h2 className="text-sm text-muted-foreground">Promedio general</h2>
        <p className="text-3xl font-semibold">{deCinco(resumen.promedio)}</p>
        <p className="text-sm text-muted-foreground">{conteo(resumen.encuestas)}</p>
      </div>
      <section aria-labelledby="titulo-mecanicos" className="flex flex-col gap-2">
        <h2 id="titulo-mecanicos" className="font-heading text-xl font-semibold">
          Por mecánico
        </h2>
        <ul className="flex flex-col">
          {resumen.porMecanico.map((m) => (
            <li
              key={m.mecanico ?? 'sin-asignar'}
              className="flex flex-wrap items-baseline gap-x-4 border-t py-2"
            >
              <span className="flex-1">{m.mecanico ?? 'Sin mecánico asignado'}</span>
              <span className="font-semibold">{deCinco(m.promedio)}</span>
              <span className="text-sm text-muted-foreground">{conteo(m.encuestas)}</span>
            </li>
          ))}
        </ul>
      </section>
      <section aria-labelledby="titulo-comentarios" className="flex flex-col gap-2">
        <h2 id="titulo-comentarios" className="font-heading text-xl font-semibold">
          Comentarios
        </h2>
        {resumen.comentarios.length === 0 ? (
          <p className="text-muted-foreground">Ninguna calificación trae comentario.</p>
        ) : (
          <>
            <ul className="flex flex-col gap-2">
              {visibles.map((c) => (
                <li key={c.ordenId}>
                  <Link
                    href={`/taller/ordenes/${c.ordenId}`}
                    className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-card p-3 hover:ring-2 hover:ring-primary"
                  >
                    <Placa placa={c.placa} />
                    <span className="font-semibold">{c.estrellas} de 5</span>
                    <span className="w-full whitespace-pre-line break-words">{c.comentario}</span>
                    <span className="w-full text-sm text-muted-foreground">
                      Orden {c.ordenNumero} · {formatoDiaCorto(diaColombia(c.creadaEn))} ·{' '}
                      {c.mecanico ?? 'Sin mecánico asignado'}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Paginacion nombre="Páginas de comentarios" {...paginacion} />
          </>
        )}
      </section>
    </>
  );
}
