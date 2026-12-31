import { z } from 'zod';

/** Catálogo de partes de un modelo. `parecido` ordena primero el de la moto de la orden. */
export const catalogoPartes = z.object({
  id: z.uuid(),
  marca: z.string(),
  modelo: z.string(),
  piezas: z.number().int(),
  /** 2: es el modelo de la moto; 1: parecido; 0: otra moto de la marca. */
  parecido: z.number().int(),
});
export type CatalogoPartes = z.infer<typeof catalogoPartes>;

export const piezaSugerida = z.object({
  ref: z.string(),
  codigo: z.string(),
  descripcion: z.string(),
  cantidad: z.number().int(),
  /** El repuesto del inventario con el mismo código, si el taller lo tiene. */
  repuesto: z
    .object({
      id: z.uuid(),
      nombre: z.string(),
      precioVenta: z.number(),
      stock: z.number(),
      vidaKm: z.number().nullable(),
      vidaDias: z.number().nullable(),
    })
    .nullable(),
});
export type PiezaSugerida = z.infer<typeof piezaSugerida>;

/** Se busca un código del fabricante leído de la caja, con o sin guiones. */
export const consultaPieza = z.strictObject({ codigo: z.string().trim().min(1).max(60) });
export type ConsultaPieza = z.infer<typeof consultaPieza>;

export const piezaPorCodigo = piezaSugerida.pick({ codigo: true, descripcion: true });
export type PiezaPorCodigo = z.infer<typeof piezaPorCodigo>;

export const sistemaCatalogo = z.object({
  sistema: z.string(),
  piezas: z.array(piezaSugerida),
});
export type SistemaCatalogo = z.infer<typeof sistemaCatalogo>;
