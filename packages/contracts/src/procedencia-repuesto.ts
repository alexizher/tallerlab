import { z } from 'zod';

export const procedenciaRepuesto = z.enum(['INVENTARIO', 'COMPRADO_FUERA', 'TRAIDO_POR_CLIENTE']);
export type ProcedenciaRepuesto = z.infer<typeof procedenciaRepuesto>;

export const PROCEDENCIA_REPUESTO: Record<ProcedenciaRepuesto, string> = {
  INVENTARIO: 'Inventario del taller',
  COMPRADO_FUERA: 'Comprado por fuera',
  TRAIDO_POR_CLIENTE: 'Lo trajo el cliente',
};

export const GARANTIA_INSTALACION =
  'La garantía del taller cubre únicamente la instalación. La pieza queda sin cobertura del taller.';

/** El cliente ofreció traer la pieza y el taller todavía no la tiene. */
export function faltaPiezaDelCliente(pieza: {
  procedencia?: ProcedenciaRepuesto | null | undefined;
  piezaEntregadaEn?: string | Date | null | undefined;
}): boolean {
  return pieza.procedencia === 'TRAIDO_POR_CLIENTE' && !pieza.piezaEntregadaEn;
}

export function procedenciaDe(datos: {
  procedencia?: ProcedenciaRepuesto | null | undefined;
  repuestoId?: string | null | undefined;
}): ProcedenciaRepuesto {
  return datos.procedencia ?? (datos.repuestoId ? 'INVENTARIO' : 'COMPRADO_FUERA');
}
