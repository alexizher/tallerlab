import { z } from 'zod';
import { clienteEnTaller } from './clientes.js';
import { repuestoInventario } from './inventario.js';
import { numeroDePagina, paginaDe } from './paginas.js';

export const consultaClientes = z.strictObject({
  q: z.string().max(200).default(''),
  archivados: z.stringbool().default(false),
  pagina: numeroDePagina,
});
export type ConsultaClientes = z.infer<typeof consultaClientes>;
export const clientesPaginados = paginaDe(clienteEnTaller);

export const consultaRepuestos = z.strictObject({
  q: z.string().max(200).optional(),
  pagina: numeroDePagina,
});
export type ConsultaRepuestos = z.infer<typeof consultaRepuestos>;
export const repuestosPaginados = paginaDe(repuestoInventario);
