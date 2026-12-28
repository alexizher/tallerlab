import { z } from 'zod';
import { metodoPago } from './ordenes.js';

const fecha = z.iso.date();

export const consultaIngresos = z
  .strictObject({ desde: fecha, hasta: fecha })
  .refine((c) => c.desde <= c.hasta, { message: 'El inicio debe ser antes del fin' });
export type ConsultaIngresos = z.infer<typeof consultaIngresos>;

export const grupoIngresos = z.object({
  nombre: z.string(),
  ordenes: z.number(),
  total: z.number(),
  /** Promedio de estrellas de las encuestas respondidas; null si nadie respondió. */
  calificacion: z.number().nullable(),
  encuestas: z.number(),
});
export type GrupoIngresos = z.infer<typeof grupoIngresos>;

export const movimientoCaja = z.object({
  registradoEn: z.iso.datetime(),
  ordenNumero: z.number().int(),
  /** "Anticipo en recepción", "Anticipo de repuesto: <descripción>" o "Pago final". */
  concepto: z.string(),
  metodo: metodoPago,
  valor: z.number(),
  /** Nombre de quien registró el pago, o su correo si no tiene nombre. */
  registradoPor: z.string(),
});
export type MovimientoCaja = z.infer<typeof movimientoCaja>;

/** Lo que entró, por la fecha en que entró la plata y no por la de la orden. */
export const cajaIngresos = z.object({
  /** Solo los medios con movimientos, de mayor a menor total. */
  porMedio: z.array(z.object({ metodo: metodoPago, total: z.number() })),
  total: z.number(),
  movimientos: z.array(movimientoCaja),
});
export type CajaIngresos = z.infer<typeof cajaIngresos>;

export const reporteIngresos = z.object({
  desde: fecha,
  hasta: fecha,
  ordenes: z.number(),
  total: z.number(),
  manoObra: z.number(),
  repuestos: z.number(),
  costoRepuestos: z.number(),
  margenRepuestos: z.number(),
  porMecanico: z.array(grupoIngresos),
  porPaquete: z.array(grupoIngresos),
  caja: cajaIngresos,
});
export type ReporteIngresos = z.infer<typeof reporteIngresos>;

const MAX_CAJA = 9_999_999_999.99;
const saldoMedio = z.number().min(-MAX_CAJA).max(MAX_CAJA).multipleOf(0.01);
const monto = saldoMedio.min(0);
const motivoCaja = z.string().trim().min(1).max(500);
const saldosPorMedio = z.record(metodoPago, z.number());

export const aperturaCaja = z.strictObject({ fecha, baseEfectivo: monto });
export type AperturaCaja = z.infer<typeof aperturaCaja>;

export const registrarEgresoCaja = z.strictObject({
  valor: monto.refine((valor) => valor > 0, 'El valor debe ser mayor a cero'),
  motivo: motivoCaja,
});
export type RegistrarEgresoCaja = z.infer<typeof registrarEgresoCaja>;

export const cerrarCaja = z.strictObject({
  contado: z.record(metodoPago, saldoMedio).refine((contado) => contado.EFECTIVO >= 0, {
    path: ['EFECTIVO'],
    message: 'El efectivo contado no puede ser negativo',
  }),
  nota: motivoCaja.optional(),
});
export type CerrarCaja = z.infer<typeof cerrarCaja>;

export const reabrirCaja = z.strictObject({ motivo: motivoCaja });
export type ReabrirCaja = z.infer<typeof reabrirCaja>;

export const cierreCaja = z.object({
  en: z.iso.datetime(),
  por: z.string(),
  usuarioId: z.uuid(),
  esperado: saldosPorMedio,
  contado: saldosPorMedio,
  diferencia: saldosPorMedio,
  nota: z.string().nullable(),
});

export const cajaDiaria = z.object({
  id: z.uuid(),
  fecha,
  baseEfectivo: z.number(),
  abiertaPor: z.string(),
  abiertaEn: z.iso.datetime(),
  esperado: saldosPorMedio,
  egresos: z.array(
    z.object({
      id: z.uuid(),
      valor: z.number(),
      motivo: z.string(),
      registradoPor: z.string(),
      registradoEn: z.iso.datetime(),
    }),
  ),
  cierre: cierreCaja.nullable(),
});
export const historialCaja = z.array(cajaDiaria);
export type CajaDiaria = z.infer<typeof cajaDiaria>;
