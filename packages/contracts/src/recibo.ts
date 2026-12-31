import { procedenciaRepuesto } from './procedencia-repuesto.js';
import { z } from 'zod';
import { metodoPago, TIPOS_PAGO } from './ordenes.js';

/** Recibo de una orden entregada. No es factura electrónica y no reemplaza la del taller. */
export const reciboOrden = z.object({
  taller: z.object({
    nombre: z.string(),
    nit: z.string().nullable(),
    razonSocial: z.string().nullable(),
    direccion: z.string().nullable(),
    whatsapp: z.string().nullable(),
  }),
  ordenNumero: z.number().int(),
  entregadaEn: z.iso.datetime(),
  placa: z.string(),
  marca: z.string(),
  modelo: z.string(),
  kmIngreso: z.number().int(),
  lineas: z.array(
    z.object({
      tipo: z.enum(['MANO_OBRA', 'REPUESTO']),
      descripcion: z.string(),
      cantidad: z.number(),
      precioUnitario: z.number(),
    }),
  ),
  total: z.number(),
  pagos: z.array(
    z.object({
      tipo: z.enum(TIPOS_PAGO),
      metodo: metodoPago,
      valor: z.number(),
      registradoEn: z.iso.datetime(),
      /** Quien recibió el pago: nombre, o correo si la persona no tiene nombre. */
      recibidoPor: z.string(),
      /** Bre-B: el cliente subió el comprobante de la transferencia. */
      conComprobante: z.boolean(),
      /** Bre-B: referencia de la transferencia, si mostrador la anotó. */
      referencia: z.string().nullable().optional(),
    }),
  ),
  /** Quien pasó la orden a entregada; null si el historial no lo guardó. */
  entregadoPor: z.string().nullable(),
  /** Repuestos instalados con su garantía y el aviso de próximo cambio. */
  repuestos: z.array(
    z.object({
      procedencia: procedenciaRepuesto.optional(),
      marca: z.string().nullable().optional(),
      descripcion: z.string(),
      /** Día en formato AAAA-MM-DD. */
      garantiaHasta: z.string().nullable(),
      proximoCambio: z.string().nullable(),
    }),
  ),
  /** Cuándo volver por un servicio: "Alineación: vuelve en 45 días, sin costo". */
  regresos: z.array(z.string()).default([]),
});
export type ReciboOrden = z.infer<typeof reciboOrden>;
