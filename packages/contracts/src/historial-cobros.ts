import { z } from 'zod';
import { TIPOS_PROPUESTA } from './ordenes.js';

export const consultaHistorialCobros = z.strictObject({
  motoId: z.uuid(),
  tipo: z.enum(TIPOS_PROPUESTA),
  descripcion: z.string().trim().min(3).max(160),
});
export type ConsultaHistorialCobros = z.infer<typeof consultaHistorialCobros>;

/** Lo que el taller cobró antes por la misma pieza o trabajo. */
export const historialCobros = z.object({
  ultimo: z
    .object({
      precioUnitario: z.number().int().positive(),
      /** Solo el día: la hora identificaría la orden. */
      fecha: z.iso.date(),
      vehiculo: z.string(),
    })
    .nullable(),
  /** Marcas que ya instaló de esa pieza, la más usada primero. */
  marcas: z.array(z.string()),
});
export type HistorialCobros = z.infer<typeof historialCobros>;
