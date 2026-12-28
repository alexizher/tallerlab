import { Result } from '../../../shared/domain/index.js';

const INTENTOS = 3;

/** Lo que devuelve un intento cuando la orden cambió de versión y hay que repetirlo. */
export const REINTENTAR = Symbol('REINTENTAR');

/**
 * Dos movimientos a la vez sobre la misma orden chocan por versión: el intento se repite con
 * datos frescos. Pasados INTENTOS intentos, la orden está demasiado ocupada.
 */
export async function conReintento<T, E>(
  intento: () => Promise<Result<T, E> | typeof REINTENTAR>,
): Promise<Result<T, E | 'OCUPADO'>> {
  for (let vuelta = 0; vuelta < INTENTOS; vuelta++) {
    const resultado = await intento();
    if (resultado !== REINTENTAR) return resultado;
  }
  return Result.fail('OCUPADO');
}
