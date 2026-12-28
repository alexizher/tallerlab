import { z } from 'zod';

export const mesComision = z.object({ mes: z.string().regex(/^[2-9]\d{3}-(0[1-9]|1[0-2])$/) });
export const asignacionComision = z.object({ mecanicoId: z.uuid().nullable() });
export const tarifaComision = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('PORCENTAJE'),
    valor: z.number().nonnegative().max(100).multipleOf(0.01),
  }),
  z.object({
    tipo: z.literal('FIJA'),
    valor: z.number().nonnegative().max(9999999999.99).multipleOf(0.01),
  }),
]);

export type TarifaComision = z.infer<typeof tarifaComision>;
export const mecanicoComision = z.object({
  id: z.uuid(),
  nombre: z.string(),
  tarifa: tarifaComision.nullable(),
});
export const asignacionesComision = z.object({
  editable: z.boolean(),
  lineas: z.array(asignacionComision.extend({ id: z.uuid(), descripcion: z.string() })),
});
export type MecanicoComision = z.infer<typeof mecanicoComision>;
export type AsignacionesComision = z.infer<typeof asignacionesComision>;

const movimientoComision = z.object({
  lineaId: z.uuid(),
  ordenId: z.uuid(),
  numeroOrden: z.number().int(),
  mecanicoId: z.uuid(),
  mecanico: z.string(),
  descripcion: z.string(),
  /** DEVOLUCION solo sale en meses liquidados cuando las devoluciones bajaban la comisión. */
  tipo: z.enum(['SERVICIO', 'DEVOLUCION']),
  fecha: z.iso.datetime(),
  totalOrden: z.number(),
  manoObra: z.number(),
  comision: z.number(),
});

export const movimientosComision = z.array(movimientoComision);
export type MovimientoComision = z.infer<typeof movimientoComision>;
export const reporteComisiones = mesComision.extend({
  liquidadoEn: z.iso.datetime().nullable(),
  movimientos: movimientosComision,
});
export type ReporteComisiones = z.infer<typeof reporteComisiones>;
