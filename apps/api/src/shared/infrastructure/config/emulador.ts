/** Donde escucha `apps/emuladores` si nadie configura otra dirección. */
export const EMULADOR_POR_DEFECTO = 'http://127.0.0.1:4010';

/**
 * Dirección de un servicio externo. Esta versión didáctica nunca llama a los proveedores
 * reales: correo, mensajería, captcha y pagos van al servidor de emuladores.
 */
export function urlEmulador(env: { EMULADOR_URL?: string | undefined }, ruta: string): string {
  return new URL(`/api/${ruta}`, env.EMULADOR_URL ?? EMULADOR_POR_DEFECTO).href;
}

/** Enlace que abre una persona para conversar con el bot, en lugar de la app de Telegram. */
export function enlaceChatTelegram(
  env: { EMULADOR_PUBLICO_URL?: string | undefined; TELEGRAM_BOT_USUARIO?: string | undefined },
  start: string,
): string {
  const url = new URL('/telegram/chat', env.EMULADOR_PUBLICO_URL ?? EMULADOR_POR_DEFECTO);
  url.searchParams.set('bot', env.TELEGRAM_BOT_USUARIO ?? '');
  url.searchParams.set('start', start);
  return url.href;
}
