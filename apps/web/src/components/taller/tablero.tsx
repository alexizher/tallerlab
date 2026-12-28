'use client';

import { type OrdenEnTablero, ordenEnTablero } from '@tallerlab/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Placa } from '@/components/placa';
import { COLUMNAS_TABLERO, ESTADO } from '@/lib/estados-orden';
import { useSesion } from '@/lib/sesion';
import { cn } from '@/lib/utils';

const REFRESCO_MS = 30_000;

export function Tablero() {
  const { api, estado } = useSesion();
  const esMecanico = estado.tipo === 'activa' && estado.sesion.usuario.rol === 'MECANICO';
  const [ordenes, setOrdenes] = useState<readonly OrdenEnTablero[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cargar = () =>
      api('/ordenes', z.array(ordenEnTablero)).then(
        (lista) => {
          setOrdenes(lista);
          setError(null);
        },
        () => setError('No se pudo actualizar el tablero.'),
      );
    void cargar();
    const intervalo = setInterval(() => void cargar(), REFRESCO_MS);
    return () => clearInterval(intervalo);
  }, [api]);

  return (
    <section className="flex flex-col gap-6">
      <h1 className="font-heading text-3xl font-bold">
        {esMecanico ? 'Mis órdenes' : 'Órdenes en el taller'}
      </h1>
      {esMecanico && ordenes?.length === 0 && (
        <p className="text-muted-foreground">
          No tienes órdenes asignadas. El admin te asigna los vehículos que vas a trabajar.
        </p>
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!ordenes ? (
        <p className="text-muted-foreground">Cargando…</p>
      ) : (
        // En el celular las columnas van una debajo de otra: en fila, las primeras quedaban fuera de la pantalla.
        <div className="flex flex-col gap-4 md:grid md:auto-cols-[minmax(14rem,1fr)] md:grid-flow-col md:overflow-x-auto md:pb-2">
          {COLUMNAS_TABLERO.map((estadoColumna) => {
            const delEstado = ordenes.filter((o) => o.estado === estadoColumna);
            return (
              <div key={estadoColumna} className="flex flex-col gap-2 rounded-lg bg-muted p-3">
                <h2 className="flex items-baseline justify-between font-heading text-lg font-semibold">
                  {ESTADO[estadoColumna].taller}
                  <span className="text-sm font-normal text-muted-foreground tabular-nums">
                    {delEstado.length}
                  </span>
                </h2>
                {delEstado.map((o) => (
                  <Link
                    key={o.id}
                    href={`/taller/ordenes/${o.id}`}
                    className={cn(
                      'flex flex-col gap-2 rounded-md bg-card p-3 hover:ring-2 hover:ring-primary',
                      estadoColumna === 'ESPERANDO_APROBACION' &&
                        'outline outline-2 outline-estado-espera',
                    )}
                  >
                    <span className="flex items-center justify-between gap-2">
                      <Placa placa={o.placa} />
                      <span className="text-sm text-muted-foreground tabular-nums">
                        Orden {o.numero}
                      </span>
                    </span>
                    <span className="font-medium">{o.servicio}</span>
                    <span className="text-sm text-muted-foreground">
                      {o.mecanico ?? 'Sin mecánico asignado'}
                    </span>
                  </Link>
                ))}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
