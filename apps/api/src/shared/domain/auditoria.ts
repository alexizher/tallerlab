/** Deja constancia de quién hizo una acción sensible, sobre qué y cuándo. */
export interface RegistroAuditoria {
  registrar(entrada: {
    usuarioId: string | null;
    accion: string;
    entidad: string;
    entidadId?: string;
    datos?: Record<string, unknown>;
    ip?: string;
  }): Promise<void>;
}

export const REGISTRO_AUDITORIA = Symbol('RegistroAuditoria');
