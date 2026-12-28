export type { TelegramCuentas } from '../../../shared/domain/telegram-cuentas.js';

export type ResultadoTelegram =
  { tipo: 'ENVIADO' } | { tipo: 'BLOQUEADO' } | { tipo: 'REINTENTAR'; esperaMs: number };

/**
 * Un botón abre una página o le avisa al bot que lo tocaron. `dentro` abre la página en la
 * ventana de Telegram; si no, en el navegador.
 */
export type BotonBot = { readonly texto: string } & (
  { readonly url: string; readonly dentro: boolean } | { readonly accion: string }
);

export interface MensajeBot {
  readonly texto: string;
  readonly botones?: readonly BotonBot[];
  /** Botones por fila. Uno si no se dice. */
  readonly columnas?: number;
  /** Muestra el botón de Telegram para compartir la ubicación. */
  readonly pedirUbicacion?: boolean;
  /** Abre el teclado para que la persona responda; es la pista del campo. */
  readonly pedirRespuesta?: string;
}

export interface ComandoBot {
  readonly command: string;
  readonly description: string;
}

export interface ClienteTelegram {
  enviar(chatId: string, texto: string, botones?: readonly BotonBot[]): Promise<ResultadoTelegram>;
  /** Quita el reloj de espera del botón que se tocó. No lanza: es solo visual. */
  contestarToque(toqueId: string): Promise<void>;
  /** Registra el webhook, los comandos y el botón de menú. Lanza si Telegram no los acepta. */
  configurar(datos: {
    webhook: string;
    secreto: string;
    comandos: readonly ComandoBot[];
  }): Promise<void>;
}

type BotonTelegram = { text: string } & (
  { web_app: { url: string } } | { url: string } | { callback_data: string }
);

export function tecladoTelegram(
  botones: readonly BotonBot[],
  columnas = 1,
): { inline_keyboard: BotonTelegram[][] } {
  const filas: BotonTelegram[][] = [];
  botones.forEach((boton, i) => {
    if (i % columnas === 0) filas.push([]);
    filas.at(-1)!.push(aTelegram(boton));
  });
  return { inline_keyboard: filas };
}

function aTelegram(boton: BotonBot): BotonTelegram {
  if ('accion' in boton) return { text: boton.texto, callback_data: boton.accion };
  return boton.dentro
    ? { text: boton.texto, web_app: { url: boton.url } }
    : { text: boton.texto, url: boton.url };
}

/** Miles con punto, hasta cientos de millones. Con un grupo más podría ser una dirección IP. */
const PRECIO = /^\d{1,3}(?:\.\d{3}){1,2}$/;

/**
 * Telegram vuelve enlace cualquier dominio, dirección IP o @usuario que vea en el texto. Los
 * nombres, direcciones y repuestos los escribe el taller: se separan para que el bot no reparta
 * enlaces ajenos. Los precios se dejan como están.
 */
export function sinEnlaces(texto: string): string {
  return texto
    .replaceAll('://', ' ')
    .replaceAll('@', ' ')
    .replace(/\d+(?:\.\d+)+(?:[/:]\S)?|\.(?=[\p{L}\d])/gu, (tramo) =>
      PRECIO.test(tramo) ? tramo : tramo.replaceAll('.', '. '),
    );
}

export const CLIENTE_TELEGRAM = Symbol('ClienteTelegram');

export interface ConfiguracionTelegram {
  EMULADOR_URL?: string | undefined;
  EMULADOR_PUBLICO_URL?: string | undefined;
  TELEGRAM_BOT_TOKEN?: string | undefined;
  TELEGRAM_BOT_USUARIO?: string | undefined;
  TELEGRAM_WEBHOOK_SECRET?: string | undefined;
}

export function telegramDisponible(config: ConfiguracionTelegram): boolean {
  return Boolean(
    config.TELEGRAM_BOT_TOKEN && config.TELEGRAM_BOT_USUARIO && config.TELEGRAM_WEBHOOK_SECRET,
  );
}
