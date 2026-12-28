import { ErrorApi } from './api';
import { esFallaDeRed } from './cola-sin-conexion';

const SESION_CERRADA = 401;
const TIEMPO_AGOTADO = 408;
const DEMASIADAS_PETICIONES = 429;
const ERROR_DEL_SERVIDOR = 500;

const PRIMERA_ESPERA_MS = 1_000;
const ESPERA_MAXIMA_MS = 15_000;

/**
 * Junta las renovaciones simultáneas en una sola petición. Cuando vence el acceso, cada
 * petición de la pantalla recibe su 401; si cada una renovara, gastarían la misma cookie.
 */
export function crearRenovador<T>(pedir: () => Promise<T>): () => Promise<T> {
  let enCurso: Promise<T> | null = null;
  return () => {
    enCurso ??= pedir().finally(() => {
      enCurso = null;
    });
    return enCurso;
  };
}

const TURNO_SESION = 'tallerlab.sesion';
let ultimoTurno: Promise<unknown> = Promise.resolve();

/**
 * Renovar, entrar y salir cambian la misma cookie: van de a uno, también entre pestañas,
 * para que una respuesta atrasada no pise la sesión de quien acaba de entrar. Sin
 * `navigator.locks` (navegador viejo o sin HTTPS) el orden vale solo dentro de la página.
 */
export function enTurno<T>(
  tarea: () => Promise<T>,
  candados: LockManager | null | undefined = globalThis.navigator?.locks,
): Promise<T> {
  if (candados) return candados.request(TURNO_SESION, tarea) as Promise<T>;
  const turno = ultimoTurno.then(tarea);
  ultimoTurno = turno.catch(() => null);
  return turno;
}

/** La renovación falló, pero la API no dijo que la sesión terminara: vale la pena insistir. */
export function esFallaPasajera(error: unknown): boolean {
  if (esFallaDeRed(error)) return true;
  if (!(error instanceof ErrorApi)) return false;
  return (
    error.status === TIEMPO_AGOTADO ||
    error.status === DEMASIADAS_PETICIONES ||
    error.status >= ERROR_DEL_SERVIDOR
  );
}

/** Repite `pedir` mientras falle de forma pasajera, esperando cada vez más hasta el tope. */
export async function recuperarConPaciencia<T>(
  pedir: () => Promise<T>,
  cancelacion: AbortSignal,
): Promise<T> {
  for (let espera = PRIMERA_ESPERA_MS; ; espera = Math.min(espera * 2, ESPERA_MAXIMA_MS)) {
    try {
      return await pedir();
    } catch (error) {
      if (!esFallaPasajera(error)) throw error;
      await new Promise((resolver) => setTimeout(resolver, espera));
      if (cancelacion.aborted) throw error;
    }
  }
}

const CLAVE_SALIDA = 'tallerlab.salida-pendiente';

/** Alguien tocó "Salir" y la API no alcanzó a enterarse: la cookie todavía sirve. */
export const salidaPendiente = {
  hay: (): boolean => localStorage.getItem(CLAVE_SALIDA) !== null,
  anotar: (): void => localStorage.setItem(CLAVE_SALIDA, '1'),
  olvidar: (): void => localStorage.removeItem(CLAVE_SALIDA),
};

/**
 * Renueva la sesión, salvo que haya una salida pendiente: entonces la termina primero y
 * responde como sesión cerrada. Así nadie entra con la cuenta de quien ya salió.
 */
export async function renovarOSalir<T>(
  renovar: () => Promise<T>,
  cerrar: () => Promise<unknown>,
  salida: typeof salidaPendiente = salidaPendiente,
): Promise<T> {
  if (!salida.hay()) return renovar();
  await cerrar();
  salida.olvidar();
  throw new ErrorApi(SESION_CERRADA, 'Tu sesión terminó. Vuelve a entrar.');
}
