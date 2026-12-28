import type { FilaIngreso, MovimientoCajaFila } from './reporte.js';

export interface IngresosRepositorio {
  /** Órdenes cobradas en el rango, por la fecha del primer pago (entregadas o no). */
  vendidas(desde: Date, hasta: Date): Promise<FilaIngreso[]>;
  /** Pagos registrados en el rango (`registradoEn >= desde AND < hasta`), del más antiguo al más nuevo. */
  cobros(desde: Date, hasta: Date): Promise<MovimientoCajaFila[]>;
}

export const INGRESOS = Symbol('Ingresos');
