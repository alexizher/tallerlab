import { z } from 'zod';

export const estadoCompra = z.enum(['PENDIENTE', 'PAGADA']);
export const lineaNuevaCompra = z.strictObject({
  repuestoId: z.uuid(),
  cantidad: z.number().min(0.01).max(100_000).multipleOf(0.01),
  costoUnitario: z.number().min(0).max(1_000_000_000).multipleOf(0.01),
});

export const nuevaCompra = z
  .strictObject({
    proveedorId: z.uuid(),
    numero: z
      .string()
      .trim()
      .min(1)
      .max(80)
      .transform((s) => s.toUpperCase()),
    fecha: z.iso.date(),
    venceEl: z.iso.date().nullable(),
    estado: estadoCompra,
    lineas: z.array(lineaNuevaCompra).min(1).max(100),
  })
  .refine(
    (c) =>
      (c.estado === 'PAGADA' || c.venceEl !== null) && (c.venceEl === null || c.venceEl >= c.fecha),
    {
      path: ['venceEl'],
      message:
        'El vencimiento de una compra pendiente debe ser igual o posterior a la fecha de factura',
    },
  );
export type NuevaCompra = z.infer<typeof nuevaCompra>;

export const compra = z.object({
  id: z.uuid(),
  numero: z.string(),
  proveedor: z.object({ id: z.uuid(), nombre: z.string() }),
  fecha: z.iso.date(),
  venceEl: z.iso.date().nullable(),
  estado: estadoCompra,
  pagadaEn: z.iso.datetime().nullable(),
  pagadaPor: z.string().nullable(),
  total: z.number(),
  tieneArchivo: z.boolean(),
});
export type Compra = z.infer<typeof compra>;

export const detalleCompra = compra.extend({
  lineas: z.array(lineaNuevaCompra.extend({ sku: z.string(), nombre: z.string() })),
});
export type DetalleCompra = z.infer<typeof detalleCompra>;

export const filtroCompras = z.strictObject({
  estado: estadoCompra.optional(),
  pagina: z.coerce.number().int().min(1).max(10000).default(1),
});
export type FiltroCompras = z.infer<typeof filtroCompras>;
export const listaCompras = z.object({
  compras: z.array(compra),
  hayMas: z.boolean(),
});

export const reposicion = z.object({
  repuestoId: z.uuid(),
  sku: z.string(),
  nombre: z.string(),
  stock: z.number(),
  minimo: z.number(),
  cantidad: z.number(),
});
export const pedidosSugeridos = z.object({
  pedidos: z.array(
    z.object({
      proveedor: z.object({ id: z.uuid(), nombre: z.string(), correo: z.email().nullable() }),
      repuestos: z.array(reposicion),
    }),
  ),
  sinProveedor: z.array(reposicion),
});
export type PedidosSugeridos = z.infer<typeof pedidosSugeridos>;
