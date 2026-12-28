import { fechaColombia, Result } from '../../../shared/domain/index.js';
import type { ConsultarDisponibilidad } from './disponibilidad.js';

export type ErrorCupoLibre = 'PAQUETE_NO_DISPONIBLE' | 'SIN_HORARIO' | 'SIN_BAHIAS' | 'SIN_CUPO';

/** La hora debe ser uno de los cupos libres del día: los mismos que ve quien reserva con sesión. */
export async function comprobarCupoLibre(
  disponibilidad: ConsultarDisponibilidad,
  paqueteId: string | undefined,
  inicio: Date,
): Promise<Result<void, ErrorCupoLibre>> {
  const cupos = await disponibilidad.ejecutar(paqueteId, fechaColombia(inicio));
  if (!cupos.ok) return cupos;
  const libre = cupos.value.some((c) => c.inicio.getTime() === inicio.getTime());
  return libre ? Result.ok(undefined) : Result.fail('SIN_CUPO');
}
