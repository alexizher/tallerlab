import { z } from 'zod';
import { numeroDePagina, paginaDe } from './paginas.js';
import { tipoMotor } from './vehiculos.js';
import { procedenciaRepuesto } from './procedencia-repuesto.js';

export const estadosCotizacion = z.enum([
  'ENVIADA',
  'ACEPTADA',
  'RECHAZADA',
  'VENCIDA',
  'CONVERTIDA',
]);
export type EstadoCotizacion = z.infer<typeof estadosCotizacion>;

const datosLinea = {
  descripcion: z.string().trim().min(1).max(160),
  cantidad: z.number().positive().max(10_000).multipleOf(0.01),
  precioUnitario: z.number().min(0).max(100_000_000).multipleOf(0.01),
};

export const lineaCotizacion = z
  .discriminatedUnion('tipo', [
    z.strictObject({ tipo: z.literal('MANO_OBRA'), ...datosLinea }),
    z.strictObject({
      tipo: z.literal('REPUESTO'),
      ...datosLinea,
      procedencia: procedenciaRepuesto,
      repuestoId: z.uuid().optional(),
    }),
  ])
  .refine(
    (linea) =>
      linea.tipo !== 'REPUESTO' ||
      ((linea.procedencia === 'INVENTARIO') === Boolean(linea.repuestoId) &&
        (linea.procedencia !== 'TRAIDO_POR_CLIENTE' || linea.precioUnitario === 0)),
    {
      message:
        'Selecciona el repuesto de inventario o registra la procedencia y el precio que correspondan.',
    },
  );

export const lineasCotizacion = z.array(lineaCotizacion).min(1).max(30);
export type LineaCotizacion = z.infer<typeof lineaCotizacion>;
export const nuevaCotizacion = z.strictObject({
  motoId: z.uuid(),
  vigenciaDias: z.number().int().min(1).max(90),
  notas: z.string().trim().max(1000).optional(),
  lineas: lineasCotizacion,
});
export type NuevaCotizacion = z.infer<typeof nuevaCotizacion>;

export const decisionCotizacion = z.strictObject({ decision: z.enum(['ACEPTADA', 'RECHAZADA']) });
export type DecisionCotizacion = z.infer<typeof decisionCotizacion>['decision'];
export const canalCotizacion = z.enum(['CORREO', 'WHATSAPP']);
export type CanalCotizacion = z.infer<typeof canalCotizacion>;

export const cotizacionPublica = z.object({
  vehiculo: z.string(),
  estado: estadosCotizacion,
  venceEn: z.iso.datetime(),
  notas: z.string().nullable(),
  total: z.number(),
  lineas: z.array(
    z.object({
      tipo: z.enum(['MANO_OBRA', 'REPUESTO']),
      descripcion: z.string(),
      cantidad: z.number(),
      precioUnitario: z.number(),
      procedencia: procedenciaRepuesto.optional(),
    }),
  ),
});
export type CotizacionPublica = z.infer<typeof cotizacionPublica>;

export const cotizacionTaller = cotizacionPublica.extend({
  id: z.uuid(),
  token: z.string(),
  creadaEn: z.iso.datetime(),
  moto: z.object({
    id: z.uuid(),
    placa: z.string(),
    kmActual: z.number(),
    motor: tipoMotor.nullable(),
  }),
  lineas: lineasCotizacion,
  ordenId: z.uuid().nullable(),
});
export type CotizacionTaller = z.infer<typeof cotizacionTaller>;
export const cotizacionesPaginadas = paginaDe(cotizacionTaller);

export const consultaCotizaciones = z.strictObject({
  estado: estadosCotizacion.optional(),
  pagina: numeroDePagina,
});
export type ConsultaCotizaciones = z.infer<typeof consultaCotizaciones>;
