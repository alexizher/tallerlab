import type { Result } from '../../../shared/domain/result.js';
import type {
  AccionPanelTaller,
  AvisosPanel,
  CambiosPanel,
  CobrosPanel,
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
  /** Deja anotada una sesión nueva y devuelve su id. */
  abrirSesion(usuarioId: string, ahora: Date): Promise<string>;
  /** La cuenta dueña de una sesión que nadie ha cerrado, si aún entra al panel. */
  deSesion(sesionId: string, usuarioId: string, ahora: Date): Promise<CuentaPlataforma | null>;
  cerrarSesion(sesionId: string): Promise<void>;
}
/** Una jornada desde el ingreso; renovar el acceso no la alarga. */
export const VIGENCIA_RECUERDO_SEGUNDOS = 12 * 60 * 60;

export interface RecuerdoPlataforma {
  readonly sesionId: string;
  readonly usuarioId: string;
  readonly huella: string;
}
export interface SesionesPlataforma {
  emitir(usuarioId: string): Promise<string>;
  verificar(token: string): Promise<string | null>;
  /** Lo que guarda la cookie: solo sirve para pedir accesos, y deja de valer si cambia la clave. */
  emitirRecuerdo(cuenta: CuentaPlataforma, sesionId: string): Promise<string>;
  leerRecuerdo(token: string): Promise<RecuerdoPlataforma | null>;
  esDeEstaClave(huella: string, cuenta: CuentaPlataforma): boolean;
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

/** Lo que ha pasado con un taller, de lo más reciente a lo más antiguo. */
export interface HistorialPanelPlataforma {
  cobros(tallerId: string, pagina: number): Promise<CobrosPanel>;
  avisos(tallerId: string, pagina: number): Promise<AvisosPanel>;
  cambios(tallerId: string, pagina: number): Promise<CambiosPanel>;
}

export const HISTORIAL_PANEL_PLATAFORMA = Symbol('HistorialPanelPlataforma');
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
