import { createHash } from 'node:crypto';
import { DIAS_DE_PRUEBA } from '@tallerlab/contracts';
import { z } from 'zod';
import { EMULADOR_POR_DEFECTO } from './emulador.js';

export const ENV = Symbol('ENV');

/**
 * sha256 de los secretos de ejemplo de .env.example y de infra/compose.dev.yml. Son
 * públicos (están en el repositorio): en producción no pueden usarse.
 */
const SECRETOS_DE_EJEMPLO = new Set([
  '2cf5e6ec387461b4bf954f587ad4d957753fcbc48bf892b5e49996b90cf3b476',
  '4736603241732c629d896f6a8466af423df8239aaeb5cec57bb5e307f4102d36',
  '6e9a1a8e8253c5e78ed04101742ec0f0cba70b3b729899f2c6c4e1f3ee0e6f36',
  '878905bb24f18844ad5241a0b13af3a0c780d1dcf1d388514b40c65fcf81b381',
]);
const CAMPOS_SECRETOS = [
  'JWT_SECRET',
  'OTP_PEPPER',
  'ENCRYPTION_KEY',
  'ADMIN_PASSWORD',
  'PROXY_SECRETO',
  'TURNSTILE_SECRET_KEY',
  'PAGOSIM_PRIVATE_KEY',
  'PAGOSIM_P_KEY',
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_WEBHOOK_SECRET',
] as const;

const esDeEjemplo = (valor: string | undefined): boolean =>
  valor !== undefined &&
  (SECRETOS_DE_EJEMPLO.has(createHash('sha256').update(valor).digest('hex')) ||
    /^(cambiar|desarrollo|prueba)[-_]/i.test(valor));

const CONFIGURACION_PAGOSIM = [
  'PAGOSIM_PUBLIC_KEY',
  'PAGOSIM_PRIVATE_KEY',
  'PAGOSIM_P_CUST_ID_CLIENTE',
  'PAGOSIM_P_KEY',
  'PAGOSIM_TEST',
  'PAYMENTS_PUBLIC_BASE_URL',
] as const;

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    /** Rol dueño de las tablas: migraciones y PrismaPlataforma. */
    DATABASE_URL: z.url(),
    /** Rol tallerlab_app, sin BYPASSRLS: PrismaTaller y todo el código de negocio. */
    DATABASE_URL_APP: z.url(),
    CORS_ORIGIN: z.url(),
    /** Servidor que reemplaza a los servicios externos (`apps/emuladores`). */
    EMULADOR_URL: z.url().default(EMULADOR_POR_DEFECTO),
    /** La misma dirección vista desde el navegador, para los enlaces. */
    EMULADOR_PUBLICO_URL: z.url().default(EMULADOR_POR_DEFECTO),
    /** Milisegundos entre lecturas del outbox. 0 lo desactiva (pruebas). */
    OUTBOX_POLL_MS: z.coerce.number().int().min(0).default(2000),
    /** La pone el despliegue (tag vX.Y.Z); en local queda 'dev'. */
    APP_VERSION: z.string().default('dev'),
    /** La pone el build de la imagen (sha corto del commit). */
    GIT_COMMIT: z.string().default('local'),
    JWT_SECRET: z.string().min(32),
    /** 32 bytes en base64 (openssl rand -base64 32). Cifra documento y teléfono. */
    ENCRYPTION_KEY: z
      .string()
      .refine((v) => Buffer.from(v, 'base64').length === 32, 'Debe ser de 32 bytes en base64'),
    /** Secreto con el que se firman los códigos OTP guardados. */
    OTP_PEPPER: z.string().min(32),
    /** Cookie de sesión solo por HTTPS. Apagar únicamente en desarrollo local. */
    COOKIE_SECURE: z.stringbool().default(true),
    /** Si ambos están definidos, al arrancar se crea el admin cuando no existe ninguno. */
    ADMIN_EMAIL: z.email().optional(),
    ADMIN_PASSWORD: z.string().min(12).optional(),
    /** Sin CORREO_API_KEY los correos se escriben en el log (solo desarrollo). */
    CORREO_API_KEY: z.string().optional(),
    /** Dirección pública del front, para los enlaces de los avisos. */
    APP_URL: z.url().default('http://localhost:3001'),
    /** Antepone el slug del taller al dominio de APP_URL. */
    APP_URL_POR_TALLER: z.stringbool().default(false),
    /** Permite cero días para probar el primer cobro; producción conserva 14 por defecto. */
    REGISTRO_DIAS_PRUEBA: z.coerce
      .number()
      .int()
      .min(0)
      .max(DIAS_DE_PRUEBA)
      .default(DIAS_DE_PRUEBA),
    /** Web Push. Sin llaves, no se envían notificaciones push. */
    VAPID_PUBLIC_KEY: z.string().optional(),
    VAPID_PRIVATE_KEY: z.string().optional(),
    VAPID_SUBJECT: z.string().default('mailto:taller@tallerlab.example'),
    /** WhatsApp Cloud API. Sin token, el canal queda apagado. */
    WHATSAPP_TOKEN: z.string().optional(),
    WHATSAPP_PHONE_ID: z.string().optional(),
    WHATSAPP_APP_SECRET: z.string().optional(),
    WHATSAPP_VERIFY_TOKEN: z.string().optional(),
    /** Número público del taller, con indicativo y sin signos (573001234567). */
    WHATSAPP_NUMERO: z
      .string()
      .regex(/^\d{10,15}$/)
      .optional(),
    TELEGRAM_BOT_TOKEN: z
      .union([z.literal(''), z.string().regex(/^\d+:[A-Za-z0-9_-]+$/)])
      .optional(),
    TELEGRAM_BOT_USUARIO: z
      .union([z.literal(''), z.string().regex(/^[A-Za-z][A-Za-z0-9_]{4,31}$/)])
      .optional(),
    TELEGRAM_WEBHOOK_SECRET: z
      .union([z.literal(''), z.string().regex(/^[A-Za-z0-9_-]{16,256}$/)])
      .optional(),
    /** Almacenamiento S3 compatible: un proveedor S3 en la nube, SeaweedFS en local. */
    S3_ENDPOINT: z.url(),
    S3_REGION: z.string().default('auto'),
    S3_BUCKET: z.string().min(3),
    S3_ACCESS_KEY_ID: z.string().min(1),
    S3_SECRET_ACCESS_KEY: z.string().min(1),
    /** Solo desarrollo: crea el bucket al arrancar si no existe. */
    S3_CREAR_BUCKET: z.stringbool().default(false),
    CORREO_AVISOS_PLATAFORMA: z.email().optional(),
    CORREO_REMITENTE: z.string().optional(),
    /** El mismo valor en el front: con él la API cree la IP del cliente que manda el proxy. */
    PROXY_SECRETO: z.string().min(32).optional(),
    TURNSTILE_SITE_KEY: z.string().trim().min(1).optional(),
    TURNSTILE_SECRET_KEY: z.string().trim().min(1).optional(),
    PAYMENTS_PROVIDER: z.enum(['off', 'pagosim']).default('off'),
    PAGOSIM_PUBLIC_KEY: z.string().trim().min(1).optional(),
    PAGOSIM_PRIVATE_KEY: z.string().trim().min(1).optional(),
    PAGOSIM_P_CUST_ID_CLIENTE: z.string().trim().min(1).optional(),
    PAGOSIM_P_KEY: z.string().trim().min(1).optional(),
    PAGOSIM_TEST: z.stringbool().optional(),
    PAYMENTS_PUBLIC_BASE_URL: z.url({ protocol: /^https?$/ }).optional(),
  })
  .refine((env) => !env.CORREO_API_KEY || env.CORREO_REMITENTE, {
    message: 'CORREO_REMITENTE es obligatorio cuando hay CORREO_API_KEY',
    path: ['CORREO_REMITENTE'],
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.CORREO_API_KEY, {
    message: 'CORREO_API_KEY es obligatorio en producción',
    path: ['CORREO_API_KEY'],
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.COOKIE_SECURE, {
    message: 'En producción la cookie de sesión va solo por HTTPS',
    path: ['COOKIE_SECURE'],
  })
  .refine((env) => env.NODE_ENV !== 'production' || !env.S3_CREAR_BUCKET, {
    message: 'S3_CREAR_BUCKET es solo para desarrollo',
    path: ['S3_CREAR_BUCKET'],
  })
  .superRefine((env, ctx) => {
    if (Boolean(env.TURNSTILE_SITE_KEY) !== Boolean(env.TURNSTILE_SECRET_KEY)) {
      ctx.addIssue({
        code: 'custom',
        path: [env.TURNSTILE_SITE_KEY ? 'TURNSTILE_SECRET_KEY' : 'TURNSTILE_SITE_KEY'],
        message: 'Turnstile requiere las dos claves',
      });
    }
    const telegram = [
      'TELEGRAM_BOT_TOKEN',
      'TELEGRAM_BOT_USUARIO',
      'TELEGRAM_WEBHOOK_SECRET',
    ] as const;
    if (telegram.some((campo) => env[campo])) {
      for (const campo of telegram) {
        if (!env[campo])
          ctx.addIssue({ code: 'custom', path: [campo], message: 'Obligatorio con Telegram' });
      }
    }
    if (env.PAYMENTS_PROVIDER === 'pagosim') {
      for (const campo of CONFIGURACION_PAGOSIM) {
        if (env[campo] === undefined) {
          ctx.addIssue({ code: 'custom', path: [campo], message: 'Obligatorio con PagoSim' });
        }
      }
      if (env.NODE_ENV === 'production' && env.PAYMENTS_PUBLIC_BASE_URL?.startsWith('http:')) {
        ctx.addIssue({
          code: 'custom',
          path: ['PAYMENTS_PUBLIC_BASE_URL'],
          message: 'Usa HTTPS en producción',
        });
      }
    }
    if (env.NODE_ENV !== 'production') return;
    for (const campo of ['TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY'] as const) {
      if (/^[123]x0{20,}[A-Z]{2}$/.test(env[campo] ?? '')) {
        ctx.addIssue({
          code: 'custom',
          path: [campo],
          message: 'Usa una clave real de Turnstile en producción',
        });
      }
    }
    for (const campo of CAMPOS_SECRETOS) {
      if (esDeEjemplo(env[campo]))
        ctx.addIssue({ code: 'custom', path: [campo], message: 'Es un valor de ejemplo' });
    }
  });

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: Record<string, string | undefined>): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Variables de entorno inválidas o faltantes: ${fields}`);
  }
  return parsed.data;
}
