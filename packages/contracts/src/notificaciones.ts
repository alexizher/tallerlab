import { z } from 'zod';

/** Servicios push de los navegadores. Cualquier otra URL se rechaza (evita SSRF). */
const SERVIDORES_PUSH_EXACTOS = new Set([
  'fcm.googleapis.com',
  'web.push.apple.com',
  // Suscripciones simuladas de esta versión didáctica (apps/web/src/lib/push-simulado.ts).
  'push.tallerlab.example',
]);
const SERVIDORES_PUSH_SUFIJOS = [
  '.push.services.mozilla.com',
  '.notify.windows.com',
  '.push.apple.com',
];

export function esEndpointPushPermitido(endpoint: string): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== 'https:' || url.port !== '' || url.username || url.password) return false;
  const host = url.hostname.toLowerCase();
  return (
    SERVIDORES_PUSH_EXACTOS.has(host) ||
    host === 'updates.push.services.mozilla.com' ||
    SERVIDORES_PUSH_SUFIJOS.some((sufijo) => host.endsWith(sufijo))
  );
}

/** Lo que entrega PushManager.subscribe() en el navegador (toJSON). */
export const suscripcionPush = z.object({
  endpoint: z
    .url()
    .max(1000)
    .refine(esEndpointPushPermitido, 'El servicio push no es de un navegador conocido'),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(10).max(100) }),
});
export type SuscripcionPushDto = z.infer<typeof suscripcionPush>;

export const canalesAviso = z.object({
  /** Clave VAPID pública para suscribirse, o null si push está apagado. */
  pushClavePublica: z.string().nullable(),
  /** Número del taller para abrir la ventana de WhatsApp, o null si no hay. */
  whatsappNumero: z.string().nullable(),
});
export type CanalesAviso = z.infer<typeof canalesAviso>;
