export interface MensajeCorreo {
  readonly para: string;
  readonly asunto: string;
  readonly texto: string;
  readonly html?: string;
  /** A dónde llega si alguien responde el correo. */
  readonly responderA?: string;
}

export interface EnviadorCorreo {
  enviar(mensaje: MensajeCorreo): Promise<void>;
}

export const ENVIADOR_CORREO = Symbol('EnviadorCorreo');
