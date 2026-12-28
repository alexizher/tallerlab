import { createHash, randomBytes } from 'node:crypto';

/** Token de 24 bytes en base64url: 32 caracteres, imposible de adivinar. */
export const FORMATO_TOKEN_ENLACE = /^[A-Za-z0-9_-]{32}$/;

/** Días que sirve un enlace de moto desde que se genera o desde la última orden. */
export const VIGENCIA_ENLACE_MOTO_DIAS = 90;

/** Días que sirve el enlace para calificar una orden entregada. */
export const VIGENCIA_ENLACE_ENCUESTA_DIAS = 30;

const BYTES_TOKEN = 24;

const DIA_MS = 24 * 60 * 60 * 1000;

export function nuevoTokenEnlace(): string {
  return randomBytes(BYTES_TOKEN).toString('base64url');
}

export function tokenEnlaceValido(token: string): boolean {
  return FORMATO_TOKEN_ENLACE.test(token);
}

/** La base guarda solo este hash: el token en claro existe únicamente al generarse. */
export function hashDeTokenEnlace(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Hasta cuándo sirve un enlace generado o renovado en `desde`. */
export function vencimientoEnlace(desde: Date, dias: number = VIGENCIA_ENLACE_MOTO_DIAS): Date {
  return new Date(desde.getTime() + dias * DIA_MS);
}

/** Un enlace sin vencimiento (o sin enlace) no sirve. */
export function enlaceVigente(venceEn: Date | null, ahora: Date): boolean {
  return venceEn !== null && venceEn.getTime() > ahora.getTime();
}
