import { fechaColombia, instanteColombia } from '../../../shared/domain/index.js';
import type { ReservaRepositorio } from '../domain/puertos.js';

/**
 * Cierra las reservas de días anteriores que nunca se cumplieron. Se espera al final del día
 * y no a la hora de la cita: si el cliente llega tarde ese día, recepción aún lo recibe.
 */
export function cerrarNoLlegaron(reservas: ReservaRepositorio, ahora: Date): Promise<void> {
  return reservas.marcarNoLlegaron(instanteColombia(fechaColombia(ahora), '00:00'));
}
