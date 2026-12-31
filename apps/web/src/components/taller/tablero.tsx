'use client';

import {
  type OrdenDemorada,
  ordenDemorada,
  type OrdenEnTablero,
  ordenEnTablero,
} from '@tallerlab/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Placa } from '@/components/placa';
import { COLUMNAS_TABLERO, ESTADO } from '@/lib/estados-orden';
import { useSesion } from '@/lib/sesion';
import { usePrimerosPasos } from '@/lib/use-primeros-pasos';
import { AvisoWhatsapp } from './aviso-whatsapp';
import { PrimerosPasos } from './primeros-pasos/inicio';
import { duracion } from '@/lib/tiempos';
import { cn } from '@/lib/utils';

const REFRESCO_MS = 30_000;
const REFRESCO_DEMORAS_MS = 300_000;

export function Tablero() {
  const { api, estado } = useSesion();
  const esMecanico = estado.tipo === 'activa' && estado.sesion.usuario.rol === 'MECANICO';
  const [ordenes, setOrdenes] = useState<readonly OrdenEnTablero[] | null>(null);
  const [demoradas, setDemoradas] = useState<ReadonlyMap<string, OrdenDemorada>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const { pasos, cargando, pendientes } = usePrimerosPasos();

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

  // Los promedios cambian despacio: se piden menos veces, y sin ellos el tablero sigue sirviendo.
  useEffect(() => {
    const cargar = () =>
      api('/tiempos/demoradas', z.array(ordenDemorada)).then(
        (lista) => setDemoradas(new Map(lista.map((d) => [d.ordenId, d]))),
        () => undefined,
      );
    void cargar();
    const intervalo = setInterval(() => void cargar(), REFRESCO_DEMORAS_MS);
    return () => clearInterval(intervalo);
  }, [api]);

  // Un taller que no ha recibido nada vería columnas en cero: se le muestra por dónde empezar.
  if (ordenes?.length === 0) {
    if (cargando) return <p className="text-muted-foreground">Cargando…</p>;
    if (pendientes.includes('MOTO'))
      return (
        <div className="flex flex-col gap-3">
          {/* El paso del horario ya pide el WhatsApp. */}
          {!pendientes.includes('HORARIO') && <AvisoWhatsapp />}
          <PrimerosPasos />
        </div>
      );
  }

  return (
    <section className="flex flex-col gap-6">
      <AvisoWhatsapp />
      {pasos && pendientes.length > 0 && (
        <Link
          href="/taller/empezar"
          className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 rounded-xl bg-accent px-4 py-2 text-lg hover:bg-accent/80"
        >
          <span>
            {pendientes.length === 1
              ? 'Te falta 1 paso para dejar listo tu taller'
              : `Te faltan ${pendientes.length} pasos para dejar listo tu taller`}
          </span>
          <span className="font-medium text-primary">Continuar</span>
        </Link>
      )}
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
                    <Demora demora={demoradas.get(o.id)} estado={o.estado} />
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

function Demora({
  demora,
  estado,
}: {
  readonly demora: OrdenDemorada | undefined;
  readonly estado: OrdenEnTablero['estado'];
}) {
  if (demora?.etapa !== estado) return null;
  return (
    <span className="border-l-4 border-estado-alerta pl-2 text-sm">
      <span className="font-medium">Demorada:</span> lleva {duracion(demora.horas)} aquí, lo normal
      es {duracion(demora.promedioHoras)}
    </span>
  );
}
