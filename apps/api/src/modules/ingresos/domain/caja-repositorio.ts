import type {
  AperturaCaja,
  CajaDiaria,
  CerrarCaja,
  ConsultaIngresos,
  RegistrarEgresoCaja,
  ReabrirCaja,
} from '@tallerlab/contracts';
import type { Result } from '../../../shared/domain/result.js';

export type ErrorCaja =
  'NO_EXISTE' | 'YA_ABIERTA' | 'CERRADA' | 'ABIERTA' | 'NOTA_REQUERIDA' | 'FECHA_FUTURA';

export interface CajaRepositorio {
  listar(consulta: ConsultaIngresos): Promise<CajaDiaria[]>;
  abrir(actorId: string, datos: AperturaCaja): Promise<Result<CajaDiaria, ErrorCaja>>;
  egreso(
    id: string,
    actorId: string,
    datos: RegistrarEgresoCaja,
  ): Promise<Result<CajaDiaria, ErrorCaja>>;
  cerrar(id: string, actorId: string, datos: CerrarCaja): Promise<Result<CajaDiaria, ErrorCaja>>;
  reabrir(id: string, actorId: string, datos: ReabrirCaja): Promise<Result<CajaDiaria, ErrorCaja>>;
}

export const CAJA_DIARIA = Symbol('CajaDiaria');
