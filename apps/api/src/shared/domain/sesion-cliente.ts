import type { Result } from './result.js';
/** Identidad valida la cookie sin emitir ni rotar credenciales. */
export interface SesionCliente {
  ejecutar(token: string, tallerId: string): Promise<Result<string, 'SESION_INVALIDA'>>;
}
export const SESION_CLIENTE = Symbol('SesionCliente');
