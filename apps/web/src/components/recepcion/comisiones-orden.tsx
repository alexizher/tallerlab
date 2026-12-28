'use client';

import {
  asignacionComision,
  asignacionesComision,
  mecanicoAsignable,
  type AsignacionesComision,
} from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { useSesion } from '@/lib/sesion';

export function ComisionesOrden({ ordenId }: { readonly ordenId: string }) {
  const { api } = useSesion();
  const ruta = `/comisiones/ordenes/${ordenId}`;
  const [datos, setDatos] = useState<AsignacionesComision | null>(null);
  const [mecanicos, setMecanicos] = useState<z.infer<typeof mecanicoAsignable>[]>([]);
  const [ocupada, setOcupada] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    Promise.all([
      api(ruta, asignacionesComision),
      api('/comisiones/mecanicos', z.array(mecanicoAsignable)),
    ]).then(
      ([asignaciones, personal]) => {
        if (!vigente) return;
        setDatos(asignaciones);
        setMecanicos(personal);
        setError(null);
      },
      (e: unknown) => {
        if (vigente)
          setError(e instanceof Error ? e.message : 'No se pudieron consultar las asignaciones.');
      },
    );
    return () => {
      vigente = false;
    };
  }, [api, ruta]);

  async function asignar(lineaId: string, mecanicoId: string | null) {
    setOcupada(lineaId);
    setError(null);
    try {
      const guardada = await api(`${ruta}/lineas/${lineaId}`, asignacionComision, {
        metodo: 'PUT',
        cuerpo: { mecanicoId },
      });
      setDatos(
        (actual) =>
          actual && {
            ...actual,
            lineas: actual.lineas.map((l) => (l.id === lineaId ? { ...l, ...guardada } : l)),
          },
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo asignar el mecánico.');
    } finally {
      setOcupada(null);
    }
  }

  if (!datos?.lineas.length) return error ? <p role="alert">{error}</p> : null;
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-heading text-xl font-semibold">Mecánicos por servicio</h2>
      {error && <p role="alert">{error}</p>}
      {datos.lineas.map((linea) => {
        const fueraDelPersonal =
          linea.mecanicoId && !mecanicos.some((m) => m.id === linea.mecanicoId);
        return (
          <label key={linea.id} className="grid gap-2 sm:grid-cols-2 sm:items-center">
            {linea.descripcion}
            <select
              className="rounded-md border bg-background px-3 py-2"
              value={linea.mecanicoId ?? ''}
              disabled={!datos.editable || ocupada !== null}
              onChange={(e) => void asignar(linea.id, e.target.value || null)}
            >
              <option value="">Sin asignar</option>
              {fueraDelPersonal && (
                <option value={linea.mecanicoId ?? ''}>Fuera del personal activo</option>
              )}
              {mecanicos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </label>
        );
      })}
    </section>
  );
}
