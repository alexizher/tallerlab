import { z } from 'zod';
export const pendienteCliente = z.object({
  id: z.string(),
  tipo: z.enum(['PROPUESTA', 'PAGO', 'AVISO']),
  titulo: z.string(),
  ruta: z.string(),
});
export const resumenPendientes = z.object({
  total: z.number().int().nonnegative(),
  hasta: z.iso.datetime(),
  elementos: z.array(pendienteCliente),
});
export type ResumenPendientes = z.infer<typeof resumenPendientes>;
export type PendienteCliente = z.infer<typeof pendienteCliente>;
export const leerAvisosPendientes = z.object({ hasta: z.iso.datetime() });
