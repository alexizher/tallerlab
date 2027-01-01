export interface MensajeCorreo {
  readonly para: string;
  readonly asunto: string;
  readonly texto: string;
  readonly html?: string;
  /** A dónde llega si alguien responde el correo. */
  readonly responderA?: string;
  /** Dos envíos con la misma clave entregan un solo correo, aunque el primero pareciera fallar. */
  readonly claveUnica?: string;
}

export interface EnviadorCorreo {
  enviar(mensaje: MensajeCorreo): Promise<void>;
}

export const ENVIADOR_CORREO = Symbol('EnviadorCorreo');
