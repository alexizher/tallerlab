import { z } from 'zod';

export const planTaller = z.enum(['BASICO', 'TALLER', 'PRO']);
export type PlanTaller = z.infer<typeof planTaller>;

export const funcionPlan = z.enum([
  'INVENTARIO',
  'RECORDATORIOS_KM',
  'CAJA_COMPLETA',
  'DOMINIO_PROPIO',
]);
export type Funcion = z.infer<typeof funcionPlan>;

/** null = ilimitado. */
const tope = z.number().int().min(1).max(10_000).nullable();
const whatsappMes = z.number().int().min(0).max(1_000_000);

export const limitesPlan = z.object({
  usuarios: tope,
  bahias: tope,
  whatsappMes,
  funciones: z
    .array(funcionPlan)
    .refine((lista) => new Set(lista).size === lista.length, 'Hay una función repetida'),
});
export type LimitesPlan = z.infer<typeof limitesPlan>;

export const datosPlan = limitesPlan.extend({
  nombre: z.string().trim().min(2).max(40),
  /** COP al mes, IVA incluido, sin decimales. */
  precioMensualCop: z.number().int().min(1).max(100_000_000),
});
export type DatosPlan = z.infer<typeof datosPlan>;

/** Lo que muestra la página de planes: precio y límites de cada uno. */
export const planPublico = datosPlan.extend({ plan: planTaller });
export type PlanPublico = z.infer<typeof planPublico>;

/** Copia de lo que incluye el plan en el momento de cobrarlo. */
export const condicionesPlan = limitesPlan.extend({ plan: planTaller, nombre: z.string() });
export type CondicionesPlan = z.infer<typeof condicionesPlan>;

/** Lo que un taller tiene distinto de su plan. Un campo ausente se hereda. */
export const ajustesPlan = z.strictObject({
  usuarios: tope.optional(),
  bahias: tope.optional(),
  whatsappMes: whatsappMes.optional(),
  funciones: z.partialRecord(funcionPlan, z.boolean()).optional(),
});
export type AjustesPlan = z.infer<typeof ajustesPlan>;

/** La prueba con la que arranca un taller nuevo; 0 días = sin prueba. */
export const condicionesPrueba = z.object({
  plan: planTaller,
  dias: z.number().int().min(0).max(365),
});
export type CondicionesPrueba = z.infer<typeof condicionesPrueba>;

export const catalogoPublico = z.object({
  planes: z.array(planPublico),
  prueba: condicionesPrueba,
});
export type CatalogoPublico = z.infer<typeof catalogoPublico>;
