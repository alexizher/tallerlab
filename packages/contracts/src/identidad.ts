import { z } from 'zod';

/** SUPERADMIN: soporte de la plataforma, entra a cualquier taller. */
export const ROLES = ['ADMIN', 'RECEPCION', 'MECANICO', 'CLIENTE', 'SUPERADMIN'] as const;
export const rol = z.enum(ROLES);
export type Rol = z.infer<typeof rol>;

const email = z.email().max(254);

export const registroCliente = z.object({
  email,
  nombre: z.string().trim().min(2).max(120),
  /** Autorización de tratamiento de datos (Ley 1581 de 2012). Debe ser true. */
  aceptaTratamientoDatos: z.literal(true),
});
export type RegistroCliente = z.infer<typeof registroCliente>;

export const solicitarOtp = z.object({ email });
export type SolicitarOtp = z.infer<typeof solicitarOtp>;

/** El personal pide de nuevo el enlace para poner su contraseña. */
export const olvideClave = z.object({ email });
export type OlvideClave = z.infer<typeof olvideClave>;

export const verificarOtp = z.object({
  email,
  codigo: z.string().regex(/^\d{6}$/),
});
export type VerificarOtp = z.infer<typeof verificarOtp>;

export const verificarEnlace = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
export type VerificarEnlace = z.infer<typeof verificarEnlace>;

export const loginPersonal = z.object({
  email,
  password: z.string().min(1).max(200),
});
export type LoginPersonal = z.infer<typeof loginPersonal>;

export const sesion = z.object({
  accessToken: z.string(),
  usuario: z.object({ id: z.uuid(), rol }),
});
export type Sesion = z.infer<typeof sesion>;

/** Roles de la membresía en un taller. */
export const ROLES_MEMBRESIA = ['ADMIN', 'RECEPCION', 'MECANICO'] as const;
export const rolMembresia = z.enum(ROLES_MEMBRESIA);
export type RolMembresia = z.infer<typeof rolMembresia>;

export const cambiarRol = z.object({ rol: rolMembresia });
export type CambiarRol = z.infer<typeof cambiarRol>;

/** Roles que el admin puede dar al crear a alguien del personal. */
export const ROLES_PERSONAL_NUEVO = ['RECEPCION', 'MECANICO'] as const;
export const MIN_CLAVE = 12;

export const nuevoPersonal = z.object({
  nombre: z.string().trim().min(2).max(80),
  email,
  rol: z.enum(ROLES_PERSONAL_NUEVO),
});
export type NuevoPersonal = z.infer<typeof nuevoPersonal>;

export const personal = z.object({
  id: z.uuid(),
  nombre: z.string().nullable(),
  email: z.string().nullable(),
  rol: rolMembresia,
  activo: z.boolean(),
  /** false mientras la persona no haya puesto su contraseña con el enlace. */
  claveDefinida: z.boolean(),
});
export type Personal = z.infer<typeof personal>;

export const cambiarActivo = z.object({ activo: z.boolean() });
export type CambiarActivo = z.infer<typeof cambiarActivo>;

export const definirClave = z.object({
  token: z.string().min(20).max(200),
  password: z.string().min(MIN_CLAVE).max(200),
});
export type DefinirClave = z.infer<typeof definirClave>;
