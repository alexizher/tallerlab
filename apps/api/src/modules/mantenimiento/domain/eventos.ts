import { DomainEvent } from '../../../shared/domain/index.js';
import type { TipoAviso } from './puertos.js';

/** Toca avisar al cliente: un repuesto por cambiar o un documento por vencer. */
export class AvisoProgramado extends DomainEvent<{
  motoId: string;
  tipo: TipoAviso;
  detalle: string;
  dias: number;
}> {
  readonly type = 'mantenimiento.aviso_programado';
}
