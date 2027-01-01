'use client';

import { useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import { z } from 'zod';

const seccion = z.enum(['talleres', 'catalogo', 'modelos', 'usuarios']);
export type SeccionPanel = z.infer<typeof seccion>;
const vista = z.enum(['suscripcion', 'accesos', 'configuracion', 'historial']);
export type VistaTaller = z.infer<typeof vista>;

export interface UbicacionPanel {
  readonly seccion: SeccionPanel;
  /** Taller abierto; null en la lista. */
  readonly taller: string | null;
  readonly vista: VistaTaller;
}

/** Lo que no se reconoce en la dirección lleva a la lista de talleres. */
export function leerUbicacion(parametros: Pick<URLSearchParams, 'get'>): UbicacionPanel {
  const leida = seccion.catch('talleres').parse(parametros.get('seccion'));
  return {
    seccion: leida,
    taller:
      leida === 'talleres' ? z.uuid().nullable().catch(null).parse(parametros.get('taller')) : null,
    vista: vista.catch('suscripcion').parse(parametros.get('vista')),
  };
}

export function direccionDe({ seccion, taller, vista }: Partial<UbicacionPanel>): string {
  const parametros = new URLSearchParams();
  if (seccion && seccion !== 'talleres') parametros.set('seccion', seccion);
  if (taller) {
    parametros.set('taller', taller);
    if (vista && vista !== 'suscripcion') parametros.set('vista', vista);
  }
  return parametros.size > 0 ? `?${parametros}` : '';
}

/** Dónde está quien usa el panel, en la dirección: recargar y volver atrás la conservan. */
export function useUbicacionPanel() {
  const ubicacion = leerUbicacion(useSearchParams());
  const ir = useCallback((destino: Partial<UbicacionPanel>) => {
    window.history.pushState(null, '', `${window.location.pathname}${direccionDe(destino)}`);
  }, []);
  return { ubicacion, ir };
}
