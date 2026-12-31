import { z } from 'zod';

const cantidadPositiva = z.number().positive().max(100_000);
const pesos = z.number().min(0).max(1_000_000_000);
const codigo = z.string().trim().min(1).max(60);

export const repuestoInventario = z.object({
  id: z.uuid(),
  sku: z.string(),
  /** Otros códigos de barras del mismo repuesto, aparte del SKU. */
  codigos: z.array(z.string()),
  nombre: z.string(),
  marca: z.string().nullable(),
  /** null para el mecánico: no ve costos de compra. */
  costoPromedio: z.number().nullable(),
  precioVenta: z.number(),
  stock: z.number(),
  stockMinimo: z.number(),
  bajoMinimo: z.boolean(),
  vidaKm: z.number().int().nullable(),
  vidaDias: z.number().int().nullable(),
});
export type RepuestoInventario = z.infer<typeof repuestoInventario>;

export const crearRepuesto = z.strictObject({
  sku: codigo,
  nombre: z.string().trim().min(2).max(120),
  marca: z.string().trim().max(80).optional(),
  precioVenta: pesos,
  stockMinimo: z.number().min(0).max(100_000),
  vidaKm: z.number().int().positive().max(200_000).nullable().optional(),
  vidaDias: z.number().int().positive().max(3650).nullable().optional(),
});
export type CrearRepuesto = z.infer<typeof crearRepuesto>;

export const MAX_CODIGOS_REPUESTO = 20;
export const codigoDeRepuesto = z.strictObject({ codigo });
export type CodigoDeRepuesto = z.infer<typeof codigoDeRepuesto>;

export const proveedor = z.object({
  id: z.uuid(),
  nombre: z.string(),
  nit: z.string().nullable(),
  telefono: z.string().nullable(),
  correo: z.email().nullable().optional(),
});
export type Proveedor = z.infer<typeof proveedor>;

export const crearProveedor = z.strictObject({
  nombre: z.string().trim().min(2).max(120),
  nit: z.string().trim().max(20).optional(),
  telefono: z.string().trim().max(20).optional(),
  correo: z.email().trim().max(254).optional(),
});
export type CrearProveedor = z.infer<typeof crearProveedor>;
export const correoProveedor = z.strictObject({ correo: z.email().trim().max(254).nullable() });
export type CorreoProveedor = z.infer<typeof correoProveedor>;

export const entradaCompra = z.strictObject({
  cantidad: cantidadPositiva,
  costoUnitario: pesos,
  proveedorId: z.uuid().optional(),
});
export type EntradaCompra = z.infer<typeof entradaCompra>;

export const ajusteInventario = z.strictObject({
  /** Positivo suma, negativo resta. */
  cantidad: z
    .number()
    .min(-100_000)
    .max(100_000)
    .refine((v) => v !== 0, 'La cantidad no puede ser cero'),
  motivo: z.string().trim().min(3).max(200),
});
export type AjusteInventario = z.infer<typeof ajusteInventario>;

export const movimientoKardex = z.object({
  id: z.uuid(),
  tipo: z.enum(['ENTRADA', 'SALIDA', 'AJUSTE']),
  cantidad: z.number(),
  costoUnitario: z.number(),
  motivo: z.string(),
  creadoEn: z.string(),
});
export type MovimientoKardex = z.infer<typeof movimientoKardex>;

/** Cada cuánto se cambia el repuesto: por km, por días o ambos (lo que llegue primero). */
export const vidaRepuesto = z.strictObject({
  vidaKm: z.number().int().positive().max(200_000).nullable().optional(),
  vidaDias: z.number().int().positive().max(3650).nullable().optional(),
});
export type VidaRepuesto = z.infer<typeof vidaRepuesto>;
