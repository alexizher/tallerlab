import { z } from 'zod';
import { MIN_CLAVE } from './identidad.js';
import { whatsappTaller } from './configuracion.js';
import { vehiculosAtendidos } from './vehiculos.js';

/** Subdominios que no pueden ser de un taller (mismos que el CHECK `taller_slug_valido`). */
export const SLUGS_RESERVADOS = ['www', 'api', 'app', 'admin', 'tallerlab', 'soporte'] as const;

const FORMATO_SLUG = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
const LARGO_MAXIMO_SLUG = 63;
const LARGO_MAXIMO_SUGERIDO = 40;

/** Etiqueta de subdominio válida, sin mirar si está reservada. */
export function formatoSlugValido(slug: string): boolean {
  return slug.length <= LARGO_MAXIMO_SLUG && FORMATO_SLUG.test(slug);
}

export function esSlugReservado(slug: string): boolean {
  return (SLUGS_RESERVADOS as readonly string[]).includes(slug);
}

/** Subdominio propuesto a partir del nombre del taller; vacío si el nombre no sirve. */
export function sugerirSlug(nombre: string): string {
  const base = nombre
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, LARGO_MAXIMO_SUGERIDO)
    .replace(/^-+|-+$/g, '');
  return esSlugReservado(base) ? `${base}-taller` : base;
}

const email = z.email().max(254);

const slug = z
  .string()
  .refine(formatoSlugValido, 'Usa letras minúsculas, números y guiones')
  .refine((valor) => !esSlugReservado(valor), 'Ese nombre está reservado');

/** Alta de un taller por su dueño: queda pendiente hasta confirmar el código del correo. */
export const registroTaller = z.object({
  nombreTaller: z.string().trim().min(2).max(120),
  slug,
  nit: z.string().trim().min(5).max(20).optional(),
  nombreAdmin: z.string().trim().min(2).max(120),
  /** Una página abierta antes de existir la pregunta no lo manda. */
  whatsapp: whatsappTaller.optional(),
  email,
  password: z.string().min(MIN_CLAVE).max(200),
  /** Una página abierta antes de existir la pregunta no lo manda. */
  vehiculos: vehiculosAtendidos.default('MOTOS'),
});
export type RegistroTaller = z.infer<typeof registroTaller>;

/** Quien inicia el registro recibe este token; confirmar exige token y código del correo. */
export const registroIniciado = z.object({ token: z.string(), mensaje: z.string() });
export type RegistroIniciado = z.infer<typeof registroIniciado>;

export const confirmarRegistroTaller = z.object({
  token: z.string().min(20).max(100),
  codigo: z.string().regex(/^\d{6}$/),
});
export type ConfirmarRegistroTaller = z.infer<typeof confirmarRegistroTaller>;

export const tallerCreado = z.object({
  url: z.url(),
  /** El correo ya tenía cuenta: entra con la contraseña que ya tenía, no con la del formulario. */
  claveExistente: z.boolean(),
});
export type TallerCreado = z.infer<typeof tallerCreado>;

export const slugDisponible = z.object({
  disponible: z.boolean(),
  motivo: z.enum(['INVALIDO', 'RESERVADO', 'EN_USO']).optional(),
});
export type SlugDisponible = z.infer<typeof slugDisponible>;

/** Días de prueba gratis con los límites del plan Taller. */
export const DIAS_DE_PRUEBA = 14;

export const SLUG_NO_DISPONIBLE = 'SLUG_NO_DISPONIBLE';
export const CODIGO_REGISTRO_INVALIDO = 'CODIGO_REGISTRO_INVALIDO';
export const REGISTRO_SATURADO = 'REGISTRO_SATURADO';
