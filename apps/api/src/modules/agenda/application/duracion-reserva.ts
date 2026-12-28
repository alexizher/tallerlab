import { Result } from '../../../shared/domain/index.js';
import type { DatosAgenda } from '../domain/puertos.js';
import { MINUTOS_REVISION } from '../domain/reserva.js';

/** Minutos que ocupa la reserva: los del paquete, o una revisión si no se escogió paquete. */
export async function duracionReserva(
  datos: DatosAgenda,
  paqueteId: string | undefined,
): Promise<Result<number, 'PAQUETE_NO_DISPONIBLE'>> {
  if (!paqueteId) return Result.ok(MINUTOS_REVISION);
  const paquete = await datos.paquete(paqueteId);
  return paquete?.activo
    ? Result.ok(paquete.minutosEstimados)
    : Result.fail('PAQUETE_NO_DISPONIBLE');
}
