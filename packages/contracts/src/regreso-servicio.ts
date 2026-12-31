import { z } from 'zod';
import { ajusteVidaRepuesto, vidaRepuestoOrden } from './vida-repuestos.js';

/** Un servicio de la orden y cuándo debe volver el vehículo por él. */
export const regresoServicio = vidaRepuestoOrden.extend({ sinCosto: z.boolean() });
export type RegresoServicio = z.infer<typeof regresoServicio>;

export const ajusteRegreso = ajusteVidaRepuesto
  .safeExtend({ sinCosto: z.boolean() })
  .refine((r) => !r.sinCosto || r.vidaKm !== null || r.vidaTiempo !== null, {
    message: 'Escribe en cuánto tiempo o en cuántos km debe volver.',
    path: ['sinCosto'],
  });
export type AjusteRegreso = z.infer<typeof ajusteRegreso>;

/** Lo que el taller le dejó dicho al cliente en una orden ya entregada. */
export const regresoPendiente = z.object({
  lineaId: z.uuid(),
  descripcion: z.string(),
  ordenNumero: z.number().int(),
  sinCosto: z.boolean(),
  /** Kilometraje al que vuelve; null si solo se dijo tiempo. */
  km: z.number().int().nullable(),
  /** Día en Colombia, AAAA-MM-DD; null si solo se dijo kilometraje. */
  fecha: z.iso.date().nullable(),
});
export type RegresoPendiente = z.infer<typeof regresoPendiente>;
