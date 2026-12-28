'use client';

import { ejemploPlaca, type OrdenEntregada, ordenEntregada } from '@tallerlab/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Placa } from '@/components/placa';
import { formatoDiaCorto, formatoHora, hoyColombia, sumarDias } from '@/lib/fechas';
import { formatoPesos } from '@/lib/formato';
import { useSesion } from '@/lib/sesion';
import { useTaller } from '@/lib/taller';

const DIAS_POR_DEFECTO = 30;
/** Espera a que dejen de escribir la placa antes de buscar. */
const ESPERA_BUSQUEDA_MS = 300;

const campo = 'rounded-md border bg-background px-3 py-2';

export function HistorialEntregadas() {
  const { api } = useSesion();
  const vehiculos = useTaller()?.vehiculos ?? 'AMBOS';
  const [desde, setDesde] = useState(() => sumarDias(hoyColombia(), -DIAS_POR_DEFECTO));
  const [hasta, setHasta] = useState(hoyColombia);
  const [placa, setPlaca] = useState('');
  const [ordenes, setOrdenes] = useState<readonly OrdenEntregada[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    const consulta = new URLSearchParams({ desde, hasta, ...(placa.trim() ? { placa } : {}) });
    const espera = setTimeout(() => {
      api(`/ordenes/entregadas?${consulta}`, z.array(ordenEntregada)).then(
        (lista) => {
          if (!vigente) return;
          setOrdenes(lista);
          setError(null);
        },
        (e: unknown) =>
          vigente && setError(e instanceof Error ? e.message : 'No se pudo cargar el historial.'),
      );
    }, ESPERA_BUSQUEDA_MS);
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
  }, [api, desde, hasta, placa]);

  return (
    <section className="flex flex-col gap-6">
      <h1 className="font-heading text-3xl font-bold">Vehículos entregados</h1>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Placa
          <input
            value={placa}
            onChange={(e) => setPlaca(e.target.value.toUpperCase())}
            placeholder={ejemploPlaca(vehiculos)}
            className={`${campo} w-44 uppercase`}
          />
        </label>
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
      {!ordenes ? (
        <p className="text-muted-foreground">Cargando…</p>
      ) : ordenes.length === 0 ? (
        <p className="text-muted-foreground">No hay vehículos entregados con ese filtro.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {ordenes.map((o) => (
            <li key={o.id}>
              <Link
                href={`/taller/ordenes/${o.id}`}
                className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-md bg-card p-3 hover:ring-2 hover:ring-primary"
              >
                <Placa placa={o.placa} />
                <span className="flex-1 font-medium">{o.servicio}</span>
                <span className="font-semibold tabular-nums">{formatoPesos(o.total)}</span>
                <span className="w-full text-sm text-muted-foreground">
                  Orden {o.numero} · {formatoDiaCorto(o.entregadaEn.slice(0, 10))}{' '}
                  {formatoHora(o.entregadaEn)} · {o.mecanico ?? 'Sin mecánico asignado'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
