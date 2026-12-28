import type {
  AsignacionesComision,
  MecanicoComision,
  ReporteComisiones,
  TarifaComision,
} from '@tallerlab/contracts';
import type { Result } from '../../../shared/domain/result.js';

export const COMISIONES = Symbol('COMISIONES');

export interface ComisionesRepositorio {
  tarifas(personal: ReadonlyArray<{ id: string; nombre: string }>): Promise<MecanicoComision[]>;
  guardarTarifa(mecanicoId: string, tarifa: TarifaComision): Promise<void>;
  asignaciones(ordenId: string): Promise<AsignacionesComision | null>;
  asignar(
    ordenId: string,
    lineaId: string,
    mecanicoId: string | null,
  ): Promise<Result<void, 'NO_EXISTE' | 'ORDEN_CERRADA'>>;
  consultar(mes: string, mecanicoId?: string): Promise<ReporteComisiones>;
  liquidar(mes: string, actorId: string): Promise<Result<ReporteComisiones, 'LIQUIDADO'>>;
}
