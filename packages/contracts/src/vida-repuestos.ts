import { z } from 'zod';
export const unidadVida = z.enum(['DIAS', 'MESES', 'ANIOS']);
export const vidaRepuesto = z
  .object({
    vidaKm: z.number().int().positive().max(1000000).nullable(),
    vidaTiempo: z.number().int().positive().max(36500).nullable(),
    vidaUnidad: unidadVida,
  })
  .refine(
    (v) =>
      v.vidaTiempo === null ||
      v.vidaTiempo * { DIAS: 1, MESES: 31, ANIOS: 366 }[v.vidaUnidad] <= 36500,
    'La vida no puede superar cien años',
  );
export const ajusteVidaRepuesto = vidaRepuesto.safeExtend({
  version: z.number().int().nonnegative(),
});
export type AjusteVidaRepuesto = z.infer<typeof ajusteVidaRepuesto>;
export const vidaRepuestoOrden = z.object({
  lineaId: z.uuid(),
  descripcion: z.string(),
  vidaKm: z.number().nullable(),
  vidaTiempo: z.number().nullable(),
  vidaUnidad: unidadVida,
});
/** Lo que el mecánico anotó al poner una pieza: a los cuántos km y cuánto dura. */
export const cambioAnotado = z.object({
  descripcion: z.string(),
  marca: z.string().nullable(),
  kmInstalacion: z.number().int().nonnegative(),
  vidaKm: z.number().int().positive(),
});
export type CambioAnotado = z.infer<typeof cambioAnotado>;
export type VidaRepuestoOrden = z.infer<typeof vidaRepuestoOrden>;
