import type { Intervalo, Ocupacion } from '../domain/cupos.js';
import { bahiasLibres } from '../domain/cupos.js';
import { CupoOcupadoError } from '../domain/puertos.js';

/**
 * Prueba las bahías libres en orden. Si otra persona ocupó una justo antes
 * (la base de datos lo rechaza), sigue con la siguiente.
 */
export async function asignarBahia(
  intervalo: Intervalo,
  bahias: readonly string[],
  ocupaciones: readonly Ocupacion[],
  guardarEn: (bahiaId: string) => Promise<void>,
): Promise<boolean> {
  for (const bahiaId of bahiasLibres(intervalo, bahias, ocupaciones)) {
    try {
      await guardarEn(bahiaId);
      return true;
    } catch (error) {
      if (!(error instanceof CupoOcupadoError)) throw error;
    }
  }
  return false;
}
