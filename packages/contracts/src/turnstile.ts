import { z } from 'zod';

export const CABECERA_TURNSTILE = 'x-turnstile-token';

export const ACCIONES_TURNSTILE = {
  '/plataforma/admin/sesion': 'login_plataforma',
  '/plataforma/registro': 'registro_taller',
  '/plataforma/registro/confirmar': 'confirmar_taller',
  '/auth/login': 'login_taller',
  '/auth/olvide-clave': 'recuperar_clave',
  '/auth/registro': 'registro_cliente',
  '/auth/otp/solicitar': 'solicitar_codigo',
  '/auth/otp/verificar': 'verificar_codigo',
  '/reservas/invitado': 'reserva_invitado',
} as const;

export type RutaTurnstile = keyof typeof ACCIONES_TURNSTILE;

export function accionTurnstile(ruta: string): string | undefined {
  if (!Object.hasOwn(ACCIONES_TURNSTILE, ruta)) return;
  return ACCIONES_TURNSTILE[ruta as RutaTurnstile];
}

export const configuracionTurnstile = z.object({ siteKey: z.string().min(1).nullable() });
