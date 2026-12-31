import type { OrdenDemorada } from '@tallerlab/contracts';
import type { BaseEntrega, FilaTiempo } from './tiempos.js';

export interface TiemposRepositorio {
  /** Promedios por etapa, del taller y de cada mecánico. El rango acota solo las columnas del mes. */
  promedios(desde: Date, hasta: Date): Promise<readonly FilaTiempo[]>;
  /** Órdenes abiertas que pasan el múltiplo del promedio de su etapa. */
  demoradas(filtro: {
    ahora: Date;
    minimo: number;
    veces: number;
    mecanicoId: string | null;
  }): Promise<readonly OrdenDemorada[]>;
  /** null si la orden no existe o ya está lista, pagada o cerrada. */
  baseEntrega(ordenId: string): Promise<BaseEntrega | null>;
}

export const TIEMPOS = Symbol('Tiempos');
