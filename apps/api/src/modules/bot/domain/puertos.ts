/** El webhook no trae taller: cada consulta dice en cuál corre. */
export interface EjecutorEnTaller {
  ejecutar<T>(tallerId: string, fn: () => Promise<T>): Promise<T>;
}
export const EJECUTOR_EN_TALLER = Symbol('EjecutorEnTaller');

export interface AjustesBot {
  /** Enlace que abre el chat con el bot y le entrega el código. */
  readonly enlaceChat: (codigo: string) => string;
  /** Secreto con el que se firman las huellas de chats y correos. */
  readonly pimienta: string;
}
export const AJUSTES_BOT = Symbol('AjustesBot');
