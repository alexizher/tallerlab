import type { Result } from '../../../shared/domain/result.js';
import type {
  AccionPanelTaller,
  ConsultaTalleresPlataforma,
  FichaPanelPlataforma,
  ListadoPanelPlataforma,
} from '@tallerlab/contracts';

export interface CuentaPlataforma {
  readonly id: string;
  readonly hashPassword: string | null;
}
export interface CuentasPlataforma {
  buscar(email: string): Promise<CuentaPlataforma | null>;
  vigente(id: string): Promise<boolean>;
}
export interface SesionesPlataforma {
  emitir(usuarioId: string): Promise<string>;
  verificar(token: string): Promise<string | null>;
}
export interface VerificadorClavePlataforma {
  hash(clave: string): Promise<string>;
  verificar(hash: string, clave: string): Promise<boolean>;
}
export interface TalleresPanelPlataforma {
  listar(consulta: ConsultaTalleresPlataforma, ahora: Date): Promise<ListadoPanelPlataforma>;
  ficha(id: string, ahora: Date): Promise<FichaPanelPlataforma | null>;
  existe(id: string): Promise<boolean>;
  aplicar(
    id: string,
    usuarioId: string,
    accion: AccionPanelTaller,
    ahora: Date,
  ): Promise<Result<void, ErrorAccionPanel>>;
}

export const CUENTAS_PLATAFORMA = Symbol('CuentasPlataforma');
export const SESIONES_PLATAFORMA = Symbol('SesionesPlataforma');
export const VERIFICADOR_CLAVE_PLATAFORMA = Symbol('VerificadorClavePlataforma');
export const TALLERES_PANEL_PLATAFORMA = Symbol('TalleresPanelPlataforma');

export type ErrorAccionPanel =
  | 'NO_EXISTE'
  | 'SIN_PERIODO'
  | 'PRUEBA_NO_APLICA'
  | 'SUSPENDIDO'
  | 'FECHA_VENCIDA'
  | 'GRATUIDAD_NO_APLICA';
