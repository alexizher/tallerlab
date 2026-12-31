'use client';

import { textoAprobada, textoAprobar } from '@/components/propuestas/textos-decision';
import { ProcedenciaPieza } from '@/components/propuestas/procedencia-pieza';

import { type PropuestaEnEnlace, propuestaEnEnlace } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { peticion } from '@/lib/api';
import { formatoPesos } from '@/lib/formato';
import { cn } from '@/lib/utils';
import { AnticipoEnlace } from './anticipo-enlace';

const ETIQUETA = {
  PENDIENTE: 'Esperando tu decisión',
  ESPERANDO_PAGO: 'Esperando pago',
  APROBADA: 'Aprobado',
  RECHAZADA: 'No aprobado',
} as const;

interface Props {
  readonly token: string;
  /** Cambia cuando la vista se recarga, para traer también los repuestos nuevos. */
  readonly version: number;
  readonly alDecidir: () => void;
}

/** Repuestos que propone el mecánico: el dueño los ve con foto y decide desde el enlace. */
export function PropuestasEnlace({ token, version, alDecidir }: Props) {
  const [propuestas, setPropuestas] = useState<readonly PropuestaEnEnlace[]>([]);
  const [decidiendo, setDecidiendo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const base = `/publico/motos/${encodeURIComponent(token)}/propuestas`;

  useEffect(() => {
    let vigente = true;
    void peticion(base, z.array(propuestaEnEnlace)).then(
      (nuevas) => {
        if (vigente) setPropuestas(nuevas);
      },
      () => {
        if (vigente) setError('No se pudieron cargar los repuestos que propone el taller.');
      },
    );
    return () => {
      vigente = false;
    };
  }, [base, version]);

  async function decidir(id: string, aprobar: boolean) {
    setDecidiendo(id);
    try {
      const propuesta = propuestas.find((p) => p.id === id);
      await peticion(`${base}/${id}/decision`, z.null(), {
        metodo: 'POST',
        cuerpo: {
          aprobar,
          ...(propuesta ? { totalVisto: propuesta.cantidad * propuesta.precioUnitario } : {}),
        },
      });
      setError(null);
      alDecidir();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar tu decisión');
    } finally {
      setDecidiendo(null);
    }
  }

  if (propuestas.length === 0) return null;
  const hayPendientes = propuestas.some((p) => p.estado === 'PENDIENTE');

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-heading text-xl font-semibold">
        {hayPendientes ? 'El mecánico necesita tu aprobación' : 'Repuestos adicionales'}
      </h2>
      {hayPendientes && (
        <p className="text-muted-foreground">
          Son cosas que no venían en el servicio. Mira las fotos y decide cada una; solo se cobra lo
          que apruebes.
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {propuestas.map((p) => {
          const valor = formatoPesos(p.cantidad * p.precioUnitario);
          return (
            <li
              key={p.id}
              className={cn(
                'flex flex-col gap-3 rounded-xl bg-card p-4',
                p.estado === 'RECHAZADA' && 'opacity-60',
              )}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-medium">
                  {p.tipo === 'MANO_OBRA' && (
                    <span className="text-muted-foreground">Mano de obra: </span>
                  )}
                  {p.descripcion}
                  <ProcedenciaPieza pieza={p} />
                  {p.cantidad !== 1 && (
                    <span className="text-muted-foreground"> x {p.cantidad}</span>
                  )}
                </p>
                <p className="font-heading text-xl font-semibold tabular-nums">{valor}</p>
              </div>
              {p.motivo && <p className="text-sm">{p.motivo}</p>}
              {p.fotos > 0 && (
                <div className="grid grid-cols-3 gap-2">
                  {Array.from({ length: p.fotos }, (_, i) => {
                    const url = `/api${base}/${p.id}/fotos/${i}?v=${encodeURIComponent(p.versionFotos ?? '')}`;
                    return (
                      <a key={i} href={url} target="_blank" rel="noreferrer" className="block">
                        {/* eslint-disable-next-line @next/next/no-img-element -- foto servida por la API */}
                        <img
                          src={url}
                          alt={`Foto ${i + 1} de ${p.descripcion}`}
                          loading="lazy"
                          className="aspect-square w-full rounded-md bg-muted object-cover"
                        />
                      </a>
                    );
                  })}
                </div>
              )}
              {p.estado === 'PENDIENTE' && p.requierePagoAnticipado && (
                <p className="rounded-md bg-muted p-3 text-sm font-medium">
                  Para pedir este repuesto debes pagarlo antes.
                </p>
              )}
              {p.estado === 'ESPERANDO_PAGO' ? (
                <AnticipoEnlace
                  ruta={`${base}/${p.id}`}
                  valor={p.cantidad * p.precioUnitario}
                  tieneComprobante={p.tieneComprobante}
                  alSubir={alDecidir}
                />
              ) : p.estado === 'PENDIENTE' ? (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="lg"
                    disabled={decidiendo !== null}
                    onClick={() => void decidir(p.id, true)}
                  >
                    {decidiendo === p.id ? 'Guardando…' : textoAprobar(p)}
                  </Button>
                  <Button
                    size="lg"
                    variant="outline"
                    disabled={decidiendo !== null}
                    onClick={() => void decidir(p.id, false)}
                  >
                    No aprobar
                  </Button>
                </div>
              ) : (
                <p
                  className={cn(
                    'text-sm font-medium',
                    p.estado === 'APROBADA' && 'text-estado-listo',
                  )}
                >
                  {p.estado === 'APROBADA' ? textoAprobada(p) : ETIQUETA[p.estado]}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
