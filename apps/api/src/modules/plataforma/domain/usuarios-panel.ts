import type { NuevoUsuarioPanel, UsuarioPanel } from '@tallerlab/contracts';
import type { Result } from '../../../shared/domain/result.js';

export type ErrorAccesoPanel = 'NO_EXISTE' | 'ES_USTED' | 'ES_PRINCIPAL';

/** Quién entra al panel de plataforma. `operador` es quien hace el cambio. */
export interface UsuariosPanelPlataforma {
  listar(operador: string): Promise<UsuarioPanel[]>;
  crear(datos: NuevoUsuarioPanel, operador: string): Promise<Result<string, 'EMAIL_EN_USO'>>;
  cambiarActivo(
    id: string,
    activo: boolean,
    operador: string,
    ahora: Date,
  ): Promise<Result<void, ErrorAccesoPanel>>;
}

export const USUARIOS_PANEL_PLATAFORMA = Symbol('UsuariosPanelPlataforma');
