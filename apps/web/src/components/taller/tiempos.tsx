'use client';

import {
  ESTADO_ORDEN,
  type ReporteTiempos,
  reporteTiempos,
  type TiempoEtapa,
} from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { hoyColombia } from '@/lib/fechas';
import { useSesion } from '@/lib/sesion';
import { duracion } from '@/lib/tiempos';

const campo = 'rounded-md border bg-background px-3 py-2';
const TODO_EL_TALLER = '';
const mesActual = () => hoyColombia().slice(0, 7);

/** Cuánto dura en promedio cada etapa, en el mes y desde el comienzo, del taller o de un mecánico. */
export function PanelTiempos() {
  const { api } = useSesion();
  const [mes, setMes] = useState(mesActual);
  const [mecanicoId, setMecanicoId] = useState(TODO_EL_TALLER);
  const [reporte, setReporte] = useState<ReporteTiempos | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    api(`/tiempos?mes=${mes}`, reporteTiempos).then(
      (r) => {
        if (!vigente) return;
        setReporte(r);
        setError(null);
      },
      () => vigente && setError('No se pudieron cargar los tiempos.'),
    );
    return () => {
      vigente = false;
    };
  }, [api, mes]);

  // Al cambiar de mes no se deja la tabla del anterior mientras llega la nueva.
  const vigente = reporte?.mes === mes ? reporte : null;
  const elegido = reporte?.mecanicos.find((m) => m.id === mecanicoId);
  return (
    <section className="flex max-w-3xl flex-col gap-6">
      <h1 className="font-heading text-3xl font-bold">Tiempos</h1>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Mes
          <input
            type="month"
            value={mes}
            max={mesActual()}
            onChange={(e) => {
              if (!e.target.value) return;
              setError(null);
              setMes(e.target.value);
            }}
            className={campo}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Mecánico
          <select
            value={elegido?.id ?? TODO_EL_TALLER}
            onChange={(e) => setMecanicoId(e.target.value)}
            className={campo}
          >
            <option value={TODO_EL_TALLER}>Todo el taller</option>
            {reporte?.mecanicos.map((m) => (
              <option key={m.id} value={m.id}>
                {m.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!vigente && !error && <p className="text-muted-foreground">Cargando…</p>}
      {vigente && <TablaTiempos etapas={elegido?.etapas ?? vigente.taller} />}
    </section>
  );
}

function TablaTiempos({ etapas }: { readonly etapas: readonly TiempoEtapa[] }) {
  if (etapas.every((e) => e.total === null)) {
    return (
      <p className="text-muted-foreground">
        Todavía no hay tiempos. Aparecen cuando las órdenes pasan de una etapa a otra.
      </p>
    );
  }
  return (
    <>
      <table className="w-full text-left">
        <thead className="border-b text-sm text-muted-foreground">
          <tr>
            <th className="py-2 pr-3 font-medium">Etapa</th>
            <th className="py-2 pr-3 font-medium">En el mes</th>
            <th className="py-2 font-medium">En total</th>
          </tr>
        </thead>
        <tbody>
          {etapas.map((e) => (
            <tr key={e.etapa} className="border-b align-top">
              <th className="py-3 pr-3 font-medium">{ESTADO_ORDEN[e.etapa].taller}</th>
              <Promedio valor={e.mes} />
              <Promedio valor={e.total} />
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm text-muted-foreground">
        Son horas corridas: incluyen noches y días cerrados. Las órdenes canceladas no cuentan. Cada
        orden se le suma al mecánico que la tiene asignada hoy.
      </p>
    </>
  );
}

function Promedio({ valor }: { readonly valor: TiempoEtapa['mes'] }) {
  if (!valor) return <td className="py-3 pr-3 text-sm text-muted-foreground">Sin datos</td>;
  return (
    <td className="py-3 pr-3 tabular-nums">
      {duracion(valor.horas)}
      <span className="block text-sm text-muted-foreground">
        {valor.ordenes} {valor.ordenes === 1 ? 'orden' : 'órdenes'}
      </span>
    </td>
  );
}
