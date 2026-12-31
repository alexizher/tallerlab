import { z } from 'zod';
import { mesComision } from './comisiones.js';

/** Etapas por las que pasa una orden abierta, en el orden del tablero. */
export const ETAPAS_ORDEN = [
  'RECIBIDA',
  'EN_DIAGNOSTICO',
  'ESPERANDO_APROBACION',
  'ESPERANDO_REPUESTO',
  'EN_REPARACION',
  'CONTROL_CALIDAD',
  'LISTA_PARA_ENTREGA',
  'PAGADA',
] as const;
export type EtapaOrden = (typeof ETAPAS_ORDEN)[number];

export const consultaTiempos = mesComision;

/** Promedio de horas corridas por orden en una etapa, y de cuántas órdenes sale. */
const promedioEtapa = z.object({ horas: z.number(), ordenes: z.number().int() });

const tiempoEtapa = z.object({
  etapa: z.enum(ETAPAS_ORDEN),
  /** null: ninguna orden salió de esa etapa. */
  mes: promedioEtapa.nullable(),
  total: promedioEtapa.nullable(),
});
export type TiempoEtapa = z.infer<typeof tiempoEtapa>;

export const reporteTiempos = z.object({
  mes: z.string(),
  taller: z.array(tiempoEtapa),
  mecanicos: z.array(z.object({ id: z.uuid(), nombre: z.string(), etapas: z.array(tiempoEtapa) })),
});
export type ReporteTiempos = z.infer<typeof reporteTiempos>;

/** Orden que lleva en su etapa más del doble de lo que dura en promedio. */
export const ordenDemorada = z.object({
  ordenId: z.uuid(),
  /** Etapa en la que se midió: si la orden ya avanzó, la marca no aplica. */
  etapa: z.enum(ETAPAS_ORDEN),
  horas: z.number(),
  promedioHoras: z.number(),
});
export type OrdenDemorada = z.infer<typeof ordenDemorada>;

export const entregaSugerida = z.object({
  /** AAAA-MM-DD; null si hay pocas órdenes para calcular o la orden ya pasó ese tiempo. */
  fecha: z.string().nullable(),
  /** Órdenes con las que se calculó. */
  ordenes: z.number().int(),
});
export type EntregaSugerida = z.infer<typeof entregaSugerida>;
