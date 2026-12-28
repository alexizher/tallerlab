import { z } from 'zod';

export const estadoTelegram = z.object({ disponible: z.boolean(), vinculado: z.boolean() });

export const enlaceTelegram = z.object({
  url: z.url({ protocol: /^https$/, hostname: /^t\.me$/ }),
  venceEn: z.iso.datetime(),
});

export const PREFIJO_RESERVAR = 'reservar-';

/** Telegram admite 64 caracteres en `start`. */
const LARGO_MAXIMO_START = 64;

/**
 * Parámetro `start` que abre las reservas de un taller. Null si su subdominio no cabe: puede
 * tener hasta 63 caracteres y el prefijo ocupa 9.
 */
export function startDeReservas(slug: string): string | null {
  const start = `${PREFIJO_RESERVAR}${slug}`;
  return start.length <= LARGO_MAXIMO_START ? start : null;
}

/** Enlace del bot para reservar en el taller. `url` es null si el subdominio es muy largo. */
export const reservasTelegram = z.object({
  disponible: z.boolean(),
  url: z.url({ protocol: /^https$/, hostname: /^t\.me$/ }).nullable(),
});
