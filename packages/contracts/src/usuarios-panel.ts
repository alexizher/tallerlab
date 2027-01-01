import { z } from 'zod';

export const usuarioPanel = z.object({
  id: z.uuid(),
  nombre: z.string().nullable(),
  email: z.string().nullable(),
  activo: z.boolean(),
  claveDefinida: z.boolean(),
  /** La cuenta con la que se entró: nadie se quita el acceso a sí mismo. */
  esPropia: z.boolean(),
  /** La cuenta de ADMIN_EMAIL conserva el acceso para que el panel no quede sin dueño. */
  esPrincipal: z.boolean(),
});
export type UsuarioPanel = z.infer<typeof usuarioPanel>;

export const usuariosPanel = z.object({ usuarios: z.array(usuarioPanel) });
export type UsuariosPanel = z.infer<typeof usuariosPanel>;

export const nuevoUsuarioPanel = z.strictObject({
  nombre: z.string().trim().min(2).max(80),
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
});
export type NuevoUsuarioPanel = z.infer<typeof nuevoUsuarioPanel>;

/** `correoEnviado` es false si la cuenta quedó creada pero el enlace no salió. */
export const altaUsuarioPanel = usuariosPanel.extend({ correoEnviado: z.boolean() });
export type AltaUsuarioPanel = z.infer<typeof altaUsuarioPanel>;
