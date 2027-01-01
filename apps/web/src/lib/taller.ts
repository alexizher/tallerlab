'use client';

import { type VitrinaTaller, vitrinaTaller } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { ErrorApi, peticion } from '@/lib/api';
import { URL_TALLERLAB } from '@/lib/sitio-publico';

/** Nombre de la plataforma: se muestra donde todavía no hay un taller en contexto. */
export const PLATAFORMA = 'TallerLab';

/** Textos del ingreso del personal cuando el taller no escribió los suyos. */
export const INGRESO_TALLER = {
  titulo: 'Entrar al taller',
  texto: 'Para el personal: administración, recepción y mecánicos.',
} as const;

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

/** Al pasar de una pantalla a otra no se vuelve a pedir lo que acaba de llegar. */
const VIGENCIA_MS = 30_000;

let ultimo: VitrinaTaller | null = null;
let cargadoEn = 0;
let enVuelo: Promise<VitrinaTaller> | null = null;

/** Una sola petición a la vez, aunque varios componentes pidan el taller juntos. */
export function cargarTaller(): Promise<VitrinaTaller> {
  if (ultimo && Date.now() - cargadoEn < VIGENCIA_MS) return Promise.resolve(ultimo);
  enVuelo ??= peticion('/configuracion/vitrina', vitrinaTaller, { limiteMs: LIMITE_MS })
    .then((taller) => {
      ultimo = taller;
      cargadoEn = Date.now();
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
    cargarTaller().then(
      (t) => vigente && setTaller(t),
      () => undefined,
    );
    return () => {
      vigente = false;
    };
  }, []);
  return taller;
}

export type ProblemaTaller = 'NO_EXISTE' | 'SUSPENDIDO';

/** Null si el error es otro: sin red o con la API caída, el taller puede existir. */
export function problemaDe(error: unknown): ProblemaTaller | null {
  if (!(error instanceof ErrorApi)) return null;
  if (error.codigo === 'TALLER_NO_EXISTE') return 'NO_EXISTE';
  return error.codigo === 'TALLER_SUSPENDIDO' ? 'SUSPENDIDO' : null;
}

/**
 * Cualquier subdominio abre la web, tenga o no un taller detrás: solo la API sabe si la
 * dirección es de un taller.
 */
export function useProblemaTaller(): ProblemaTaller | null {
  const [problema, setProblema] = useState<ProblemaTaller | null>(null);
  useEffect(() => {
    let vigente = true;
    cargarTaller().then(
      () => vigente && setProblema(null),
      (error: unknown) => vigente && setProblema(problemaDe(error)),
    );
    return () => {
      vigente = false;
    };
  }, []);
  return problema;
}

const DOMINIO = new URL(URL_TALLERLAB).hostname;

export function avisoDeTaller(
  problema: ProblemaTaller,
  direccion: string,
): { readonly titulo: string; readonly texto: string } {
  if (problema === 'SUSPENDIDO')
    return {
      titulo: 'La página de este taller no está disponible',
      texto:
        'Por ahora no puedes reservar ni consultar aquí. Comunícate directamente con el taller.',
    };
  if (direccion === DOMINIO || direccion === `www.${DOMINIO}`)
    return {
      titulo: 'Falta el nombre del taller',
      texto: `Esta es la página de TallerLab. Cada taller tiene su propia dirección, como mitaller.${DOMINIO}. Pídele al taller su enlace.`,
    };
  return {
    titulo: 'No hay un taller en esta dirección',
    texto: `Ningún taller está registrado como ${direccion}. Revisa que el enlace esté bien escrito o pídeselo de nuevo al taller.`,
  };
}
