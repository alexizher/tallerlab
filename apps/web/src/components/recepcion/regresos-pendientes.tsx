'use client';

import { type RegresoPendiente, regresoPendiente } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';
import { cuandoSeLeDijo } from './regresos';

interface Props {
  readonly motoId: string;
  /** En la orden se puede dar por hecho; al recibir solo se informa. */
  readonly conBoton?: boolean;
}

/** Lo que el taller le dejó dicho en otra visita, para no cobrarle lo que ya va incluido. */
export function RegresosPendientes({ motoId, conBoton = false }: Props) {
  const { api } = useSesion();
  const [regresos, setRegresos] = useState<readonly RegresoPendiente[]>([]);
  const [cerrando, setCerrando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    api(`/motos/${motoId}/regresos`, z.array(regresoPendiente)).then(
      (lista) => vigente && setRegresos(lista),
      () => vigente && setError('No pudimos consultar si tiene visitas pendientes.'),
    );
    return () => {
      vigente = false;
    };
  }, [api, motoId]);

  async function hecho(lineaId: string) {
    setCerrando(lineaId);
    setError(null);
    try {
      await api(`/motos/${motoId}/regresos/${lineaId}/hecho`, z.null(), { metodo: 'POST' });
      setRegresos((lista) => lista.filter((r) => r.lineaId !== lineaId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar.');
    } finally {
      setCerrando(null);
    }
  }

  if (regresos.length === 0 && !error) return null;
  return (
    <section
      aria-label="Visitas que quedaron pendientes"
      className="flex flex-col gap-3 rounded-md border border-sky-600 bg-sky-50 p-4 text-sky-950"
    >
      <h2 className="font-heading text-lg font-semibold">Le dijeron que volviera</h2>
      <ul className="flex flex-col gap-3">
        {regresos.map((r) => (
          <li key={r.lineaId} className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-medium">
                {r.descripcion}
                {r.sinCosto && ', sin costo'}
              </p>
              <p className="text-sm">{cuandoSeLeDijo(r)}</p>
            </div>
            {conBoton && (
              <Button
                variant="outline"
                className="h-12 px-5 text-base"
                disabled={cerrando !== null}
                onClick={() => void hecho(r.lineaId)}
              >
                {cerrando === r.lineaId ? 'Guardando…' : 'Ya se le hizo'}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-sm">
          {error}
        </p>
      )}
    </section>
  );
}
