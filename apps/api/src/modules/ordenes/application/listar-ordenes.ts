import { Inject, Injectable } from '@nestjs/common';
import type {
  ConsultaEntregadas,
  OrdenEnTablero,
  OrdenEntregada,
  Pagina,
} from '@tallerlab/contracts';
import { esPersonal, type UsuarioAutenticado } from '../../../shared/domain/index.js';
import { ORDEN_REPOSITORIO, type OrdenRepositorio } from '../domain/puertos.js';

const UN_DIA_MS = 86_400_000;

@Injectable()
export class ListarOrdenes {
  constructor(@Inject(ORDEN_REPOSITORIO) private readonly ordenes: OrdenRepositorio) {}

  /**
   * Admin y recepción: el tablero completo. Mecánico: solo las que le asignaron.
   * Cliente: las órdenes abiertas de sus motos.
   */
  ejecutar(actor: UsuarioAutenticado): Promise<readonly OrdenEnTablero[]> {
    if (!esPersonal(actor)) return this.ordenes.abiertas({ propietarioId: actor.id });
    if (actor.rol === 'MECANICO') return this.ordenes.abiertas({ mecanicoId: actor.id });
    return this.ordenes.abiertas({});
  }

  /** Historial de entregadas por día de Colombia (UTC-5, sin horario de verano). */
  entregadas({ desde, hasta, placa, pagina }: ConsultaEntregadas): Promise<Pagina<OrdenEntregada>> {
    const fin = new Date(new Date(`${hasta}T00:00:00-05:00`).getTime() + UN_DIA_MS);
    return this.ordenes.entregadas({
      desde: new Date(`${desde}T00:00:00-05:00`),
      hasta: fin,
      placa,
      pagina,
    });
  }
}
