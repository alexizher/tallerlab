import { z } from 'zod';

const tarjetaSchema = z.object({
  marca: z.string().nullable(),
  ultimosCuatro: z.string().nullable(),
});
const estadoCobro = z.enum(['PENDIENTE', 'APROBADO', 'RECHAZADO', 'FALLIDO']);

export const configuracionSchema = z.object({
  proveedor: z.enum(['off', 'pagosim']),
  llavePublica: z.string().nullable(),
  prueba: z.boolean(),
  taller: z.object({ nombre: z.string(), slug: z.string() }),
  personalizado: z.boolean(),
  planNombre: z.string(),
  planActualNombre: z.string(),
  valorCop: z.number(),
  exentoCobro: z.boolean(),
  gratisHasta: z.string().nullable(),
  renovacionAuto: z.boolean(),
  tienePerfil: z.boolean(),
  tarjeta: tarjetaSchema.extend({ vence: z.string().nullable() }).nullable(),
  pruebaHasta: z.string().nullable(),
  coberturaHasta: z.string().nullable(),
  periodoPagadoDesde: z.string().nullable(),
  periodoPagadoHasta: z.string().nullable(),
  periodoInicioSiguiente: z.string(),
  periodoFinSiguiente: z.string(),
  proximaFechaCobro: z.string().nullable(),
  proximoCobroSiPagaHoy: z.string(),
  pagoEnCurso: z.lazy(() => estadoCobroSchema).nullable(),
});
export const renovacionSchema = z.object({ renovacionAuto: z.boolean() });
export const checkoutSchema = z.object({
  estado: z.enum(['APROBADO', 'PENDIENTE']),
  bill: z.string(),
  plan: z.string(),
  valorCop: z.number(),
  periodoFin: z.string().or(z.date()).optional(),
  tarjeta: tarjetaSchema.optional(),
});
export const estadoCobroSchema = z.object({
  estado: estadoCobro,
  bill: z.string(),
  plan: z.string(),
  valorCop: z.number(),
  periodoFin: z.string().or(z.date()),
});
export const historialSchema = z.object({
  cobros: z.array(
    z.object({
      bill: z.string(),
      estado: estadoCobro,
      planNombre: z.string(),
      valorCop: z.number(),
      creadoEn: z.string(),
      periodo: z.object({ inicio: z.string(), fin: z.string() }).nullable(),
    }),
  ),
  siguienteCursor: z.string().nullable(),
});

export const preparacionSchema = z.object({ listo: z.literal(true) });

export type Configuracion = z.infer<typeof configuracionSchema>;
export type EstadoCobro = z.infer<typeof estadoCobroSchema>;
export type Historial = z.infer<typeof historialSchema>;

const formatoFecha = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

export function fechaLarga(valor: string | null): string | null {
  return valor ? formatoFecha.format(new Date(valor)) : null;
}

export const pesos = (valor: number) => `$${valor.toLocaleString('es-CO')} COP`;
