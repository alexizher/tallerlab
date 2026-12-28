import type { LineaOrden } from './orden.js';

export interface PaqueteParaOrden {
  readonly nombre: string;
  readonly precioManoObra: number;
  readonly repuestos: readonly {
    readonly repuestoId: string;
    readonly nombre: string;
    readonly cantidad: number;
    readonly precioVenta: number;
  }[];
}

/** Las líneas iniciales de una orden salen del paquete: mano de obra más sus repuestos. */
export const OrdenFactory = {
  lineasDesdePaquete(paquete: PaqueteParaOrden): LineaOrden[] {
    return [
      {
        tipo: 'MANO_OBRA',
        repuestoId: null,
        descripcion: paquete.nombre,
        cantidad: 1,
        precioUnitario: paquete.precioManoObra,
        origen: 'PAQUETE',
      },
      ...paquete.repuestos.map((r) => ({
        tipo: 'REPUESTO' as const,
        procedencia: 'INVENTARIO' as const,
        repuestoId: r.repuestoId,
        descripcion: r.nombre,
        cantidad: r.cantidad,
        precioUnitario: r.precioVenta,
        origen: 'PAQUETE' as const,
      })),
    ];
  },
};
