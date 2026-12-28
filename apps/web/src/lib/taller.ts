'use client';

import { type VitrinaTaller, vitrinaTaller } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { peticion } from '@/lib/api';

/** Nombre de la plataforma: se muestra donde todavía no hay un taller en contexto. */
export const PLATAFORMA = 'TallerLab';

/** La API puede tardar en arrancar. */
const LIMITE_MS = 60_000;

/** El nombre del taller, o el de la plataforma mientras carga o si la API no contesta. */
export function nombreParaMostrar(taller: Pick<VitrinaTaller, 'nombre'> | null): string {
  return taller?.nombre ?? PLATAFORMA;
}

/** Responsable de los datos personales: la razón social y, si no hay, el nombre del taller. */
export function responsableDeDatos(
  taller: Pick<VitrinaTaller, 'nombre' | 'razonSocial'> | null,
): string | null {
  return taller ? (taller.razonSocial ?? taller.nombre) : null;
}

let ultimo: VitrinaTaller | null = null;
let enVuelo: Promise<VitrinaTaller> | null = null;

/** Una sola petición a la vez, aunque varios componentes pidan el taller juntos. */
function cargar(): Promise<VitrinaTaller> {
  enVuelo ??= peticion('/configuracion/vitrina', vitrinaTaller, { limiteMs: LIMITE_MS })
    .then((taller) => {
      ultimo = taller;
      return taller;
    })
    .finally(() => {
      enVuelo = null;
    });
  return enVuelo;
}

/**
 * Datos públicos del taller (sin sesión). Muestra lo último que se cargó mientras llega la
 * respuesta nueva, así un cambio de nombre en Configuración se ve al recargar.
 */
export function useTaller(): VitrinaTaller | null {
  const [taller, setTaller] = useState<VitrinaTaller | null>(ultimo);
  useEffect(() => {
    let vigente = true;
    cargar().then(
      (t) => vigente && setTaller(t),
      () => undefined,
    );
    return () => {
      vigente = false;
    };
  }, []);
  return taller;
}
