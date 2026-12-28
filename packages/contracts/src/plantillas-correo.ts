import { z } from 'zod';

export const clavePlantillaCorreo = z.enum([
  'reservaConfirmada',
  'reservaReprogramada',
  'reservaCancelada',
  'vehiculoRecibido',
  'diagnostico',
  'esperaRepuesto',
  'ordenCancelada',
  'repuestoPropuesto',
  'anticipoRecalculado',
  'comprobanteRechazado',
  'anticipoCancelado',
  'vehiculoListo',
  'pagoRecibido',
  'vehiculoEntregado',
  'mantenimiento',
  'kilometraje',
  'soat',
  'tecnomecanica',
]);
export type ClavePlantillaCorreo = z.infer<typeof clavePlantillaCorreo>;

export const textoPlantillaCorreo = z.object({
  asunto: z
    .string()
    .trim()
    .min(1)
    .max(180)
    .refine((s) => !/[\r\n]/.test(s), 'Escribe el asunto en una sola línea'),
  cuerpo: z.string().trim().min(1).max(5000),
});
export type TextoPlantillaCorreo = z.infer<typeof textoPlantillaCorreo>;

export const plantillaCorreo = z.object({
  clave: clavePlantillaCorreo,
  nombre: z.string(),
  variables: z.array(z.string()),
  predeterminada: textoPlantillaCorreo,
  personalizada: textoPlantillaCorreo.nullable(),
});
export type PlantillaCorreo = z.infer<typeof plantillaCorreo>;

export const vistaPreviaCorreo = z.object({
  asunto: z.string(),
  texto: z.string(),
  html: z.string(),
});
