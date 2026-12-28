import { createHash } from 'node:crypto';

export const VIGENCIA_CODIGO_MS = 10 * 60_000;

/** El código de vinculación se guarda solo como huella. */
export const huellaDeCodigo = (codigo: string): string =>
  createHash('sha256').update(codigo).digest('hex');

/** Quién pasó su límite de solicitudes por correo, o null si se puede enviar. */
export type LimiteIntento = 'CHAT' | 'CORREO' | null;

export type ReservaTelegram =
  | { tipo: 'SIN_CHAT' }
  | { tipo: 'ESPERAR'; esperaMs: number }
  | { tipo: 'LISTO'; chatId: string; vinculo: number };

export interface TelegramCuentas {
  estaVinculada(usuarioId: string): Promise<boolean>;
  /** False si la cuenta está inactiva o acaba de cambiar la contraseña. */
  guardarCodigo(usuarioId: string, hash: string, venceEn: Date): Promise<boolean>;
  /** Anota una solicitud de "Ya soy cliente" y dice si pasó el límite por hora. */
  registrarIntento(chatHuella: string, correoHuella: string, ahora: Date): Promise<LimiteIntento>;
  /** False si el código venció, ya se usó o el chat pertenece a otra cuenta. */
  vincular(
    hash: string,
    chatId: string,
    en: Date,
    actualizacion: number,
    ahora: Date,
  ): Promise<boolean>;
  desactivar(usuarioId: string): Promise<void>;
  desactivarChat(chatId: string, en: Date, actualizacion: number): Promise<void>;
  reservar(usuarioId: string): Promise<ReservaTelegram>;
  bloquear(usuarioId: string, chatId: string, vinculo: number): Promise<void>;
  pausar(esperaMs: number): Promise<void>;
}

export const TELEGRAM_CUENTAS = Symbol('TelegramCuentas');
