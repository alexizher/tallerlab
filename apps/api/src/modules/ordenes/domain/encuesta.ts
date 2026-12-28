import type { NombreEstado } from './estados-orden.js';
import { DomainEvent, Result } from '../../../shared/domain/index.js';

export const ESTRELLAS_MIN = 1;
export const ESTRELLAS_MAX = 5;

export type ErrorEncuesta = 'NO_ENTREGADA' | 'ESTRELLAS_INVALIDAS';

/** Lo que el cliente opina de la orden ya entregada. Responderla es opcional. */
export class Encuesta {
  private constructor(
    readonly estrellas: number,
    readonly comentario: string | null,
  ) {}

  requiereSeguimiento(): boolean {
    return this.estrellas <= 3;
  }

  static responder(
    estadoOrden: NombreEstado,
    estrellas: number,
    comentario: string | null,
  ): Result<Encuesta, ErrorEncuesta> {
    if (estadoOrden !== 'ENTREGADA') return Result.fail('NO_ENTREGADA');
    if (!Number.isInteger(estrellas) || estrellas < ESTRELLAS_MIN || estrellas > ESTRELLAS_MAX) {
      return Result.fail('ESTRELLAS_INVALIDAS');
    }
    const texto = comentario?.trim() ?? '';
    return Result.ok(new Encuesta(estrellas, texto === '' ? null : texto));
  }
}

export class CalificacionBaja extends DomainEvent<{ estrellas: number }> {
  readonly type = 'ordenes.calificacion_baja';
}

/** La orden se entregó y ya tiene enlace para calificar: falta mandárselo al cliente. */
export class EncuestaSolicitada extends DomainEvent<Record<string, never>> {
  readonly type = 'ordenes.encuesta_solicitada';
}
