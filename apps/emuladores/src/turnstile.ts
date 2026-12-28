import { esObjeto } from './validar.ts';

/** El token lo crea `apps/web/public/emuladores/turnstile.js` con la acción y el sitio. */
const PREFIJO = 'captcha_prueba.';

export function verificarCaptcha(token: string): Record<string, unknown> {
  const rechazo = { success: false, 'error-codes': ['invalid-input-response'] };
  if (!token.startsWith(PREFIJO)) return rechazo;
  try {
    const datos: unknown = JSON.parse(
      Buffer.from(token.slice(PREFIJO.length), 'base64url').toString('utf8'),
    );
    if (!esObjeto(datos)) return rechazo;
    return { success: true, action: datos.accion, hostname: datos.sitio };
  } catch {
    return rechazo;
  }
}
