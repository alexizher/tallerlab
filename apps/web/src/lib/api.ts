import {
  accionTurnstile,
  CABECERA_TURNSTILE,
  CABECERA_VISITA,
  LIMITE_DEL_PLAN,
  PLAN_SIN_FUNCION,
  rutaSinDatos,
  TALLER_SOLO_LECTURA,
} from '@tallerlab/contracts';
import type { z } from 'zod';
import { vigilarPeticion } from './espera-api';
import { idVisita, registrarError } from './registro';
import { avisarSoloLectura } from './solo-lectura';
import { tokenTurnstile } from './turnstile';

export class ErrorApi extends Error {
  constructor(
    readonly status: number,
    mensaje: string,
    /** Código de la API, cuando la pantalla debe distinguir el motivo. */
    readonly codigo: string | null = null,
  ) {
    super(mensaje);
    this.name = 'ErrorApi';
  }
}

/** El plan del taller no incluye la función o llegó a su tope: se invita a subir de plan. */
export function esErrorDePlan(codigo: unknown): boolean {
  return codigo === PLAN_SIN_FUNCION || codigo === LIMITE_DEL_PLAN;
}

const INVITACION_DE_PLAN = 'Sube de plan para seguir.';

export interface OpcionesPeticion {
  readonly metodo?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  readonly cuerpo?: unknown;
  readonly token?: string | null;
  /** Si la API no contesta en este tiempo, se deja de esperar y se avisa. */
  readonly limiteMs?: number;
  /** Progreso de carga para envíos multipartes de archivos. */
  readonly alProgresar?: (porcentaje: number) => void;
}

/**
 * Llama a la API a través del mismo dominio (/api, ver src/lib/proxy-api.ts) y valida
 * la respuesta con su esquema. Un FormData se envía tal cual (subida de archivos).
 */
export async function peticion<S extends z.ZodType>(
  ruta: string,
  esquema: S,
  opciones: OpcionesPeticion = {},
): Promise<z.infer<S>> {
  const respuesta = await enviar(ruta, opciones);
  // Un 201 o 204 puede venir sin cuerpo: eso no es un error.
  const texto = await respuesta.text();
  try {
    const datos: unknown = texto ? JSON.parse(texto) : null;
    return esquema.parse(datos);
  } catch (error: unknown) {
    // La API contestó bien, pero no lo que la web espera: solo se ve desde aquí.
    registrarError(new Error(`Respuesta inesperada de ${rutaSinDatos(ruta)}`, { cause: error }));
    throw error;
  }
}

export async function peticionBinaria(ruta: string, token: string | null): Promise<Blob> {
  return (await enviar(ruta, { token })).blob();
}

/** Como peticionBinaria, pero también devuelve las cabeceras de la respuesta. */
export async function peticionArchivo(
  ruta: string,
  token: string | null,
): Promise<{ blob: Blob; cabeceras: Headers }> {
  const respuesta = await enviar(ruta, { token });
  return { blob: await respuesta.blob(), cabeceras: respuesta.headers };
}

const PESO_EXCEDIDO = 413;
const SIN_RESPUESTA_A_TIEMPO = 408;

/** El texto de la API si lo trae; si no, uno que diga qué hacer. */
export function mensajeDeError(estado: number, error: { message?: unknown } | null): string {
  if (typeof error?.message === 'string') return error.message;
  if (estado === PESO_EXCEDIDO) return 'Las fotos pesan demasiado. Envía menos fotos a la vez.';
  return 'No se pudo completar la acción';
}

async function enviar(
  ruta: string,
  { metodo = 'GET', cuerpo, token, limiteMs, alProgresar }: OpcionesPeticion,
) {
  const esArchivo = cuerpo instanceof FormData;
  const headers: Record<string, string> = { [CABECERA_VISITA]: idVisita() };
  const accion = metodo === 'POST' && accionTurnstile(ruta);
  if (accion) {
    const respuesta = await tokenTurnstile(accion);
    if (respuesta) headers[CABECERA_TURNSTILE] = respuesta;
  }
  if (token) headers.Authorization = `Bearer ${token}`;
  if (cuerpo !== undefined && !esArchivo) headers['Content-Type'] = 'application/json';
  const init: RequestInit = { method: metodo, headers, credentials: 'same-origin' };
  if (cuerpo !== undefined) init.body = esArchivo ? cuerpo : JSON.stringify(cuerpo);
  if (limiteMs !== undefined) init.signal = AbortSignal.timeout(limiteMs);

  const terminar = vigilarPeticion();
  const solicitud =
    esArchivo && alProgresar
      ? enviarArchivoConProgreso(`/api${ruta}`, metodo, cuerpo, headers, limiteMs, alProgresar)
      : fetch(`/api${ruta}`, init);
  const respuesta = await solicitud.finally(terminar).catch((error: unknown) => {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new ErrorApi(
        SIN_RESPUESTA_A_TIEMPO,
        'El servidor no respondió a tiempo. Revisa la orden antes de intentar otra vez.',
      );
    }
    throw error;
  });
  if (!respuesta.ok) {
    const error = (await respuesta.json().catch(() => null)) as {
      message?: unknown;
      code?: unknown;
    } | null;
    if (error?.code === TALLER_SOLO_LECTURA) avisarSoloLectura();
    const mensaje = mensajeDeError(respuesta.status, error);
    throw new ErrorApi(
      respuesta.status,
      esErrorDePlan(error?.code) ? `${mensaje} ${INVITACION_DE_PLAN}` : mensaje,
      typeof error?.code === 'string' ? error.code : null,
    );
  }
  return respuesta;
}

function enviarArchivoConProgreso(
  ruta: string,
  metodo: string,
  cuerpo: FormData,
  cabeceras: Readonly<Record<string, string>>,
  limiteMs: number | undefined,
  alProgresar: (porcentaje: number) => void,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const solicitud = new XMLHttpRequest();
    solicitud.open(metodo, ruta);
    solicitud.withCredentials = true;
    if (limiteMs !== undefined) solicitud.timeout = limiteMs;
    for (const [nombre, valor] of Object.entries(cabeceras))
      solicitud.setRequestHeader(nombre, valor);
    solicitud.upload.addEventListener('progress', (evento) => {
      if (evento.lengthComputable && evento.total > 0)
        alProgresar(Math.min(100, Math.floor((evento.loaded / evento.total) * 100)));
    });
    solicitud.addEventListener('load', () => {
      const cabecerasRespuesta = new Headers();
      for (const linea of solicitud
        .getAllResponseHeaders()
        .trim()
        .split(/[\r\n]+/)) {
        const separador = linea.indexOf(':');
        if (separador > 0)
          cabecerasRespuesta.append(
            linea.slice(0, separador).trim(),
            linea.slice(separador + 1).trim(),
          );
      }
      resolve(
        new Response(
          solicitud.status === 204 || solicitud.status === 304 ? null : solicitud.responseText,
          {
            status: solicitud.status,
            statusText: solicitud.statusText,
            headers: cabecerasRespuesta,
          },
        ),
      );
    });
    solicitud.addEventListener('error', () =>
      reject(new TypeError('Error de red al subir el archivo')),
    );
    solicitud.addEventListener('timeout', () =>
      reject(new DOMException('Tiempo agotado', 'TimeoutError')),
    );
    solicitud.addEventListener('abort', () =>
      reject(new DOMException('Carga cancelada', 'AbortError')),
    );
    solicitud.send(cuerpo);
  });
}
