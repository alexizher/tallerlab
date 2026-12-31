import type { EntregaSugerida, OrdenDemorada, ReporteTiempos } from '@tallerlab/contracts';
import { Inject, Injectable } from '@nestjs/common';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import { inicioDelDia } from '../../../shared/domain/fecha-colombia.js';
import { ProximoDiaAbierto } from '../../agenda/index.js';
import { TIEMPOS, type TiemposRepositorio } from '../domain/puertos.js';
import {
  armarReporte,
  instanteDeEntrega,
  MINIMO_ORDENES,
  VECES_PROMEDIO,
} from '../domain/tiempos.js';

function mesSiguiente(mes: string): string {
  const [anio = 0, numero = 1] = mes.split('-').map(Number);
  return new Date(Date.UTC(anio, numero, 1)).toISOString().slice(0, 7);
}

@Injectable()
export class ConsultarTiempos {
  constructor(
    @Inject(TIEMPOS) private readonly tiempos: TiemposRepositorio,
    private readonly proximoDia: ProximoDiaAbierto,
  ) {}

  async reporte(mes: string): Promise<ReporteTiempos> {
    const filas = await this.tiempos.promedios(
      inicioDelDia(`${mes}-01`),
      inicioDelDia(`${mesSiguiente(mes)}-01`),
    );
    return armarReporte(mes, filas);
  }

  /** El mecánico recibe solo las suyas, igual que en el tablero. */
  demoradas(actor: UsuarioAutenticado): Promise<readonly OrdenDemorada[]> {
    return this.tiempos.demoradas({
      ahora: new Date(),
      minimo: MINIMO_ORDENES,
      veces: VECES_PROMEDIO,
      mecanicoId: actor.rol === 'MECANICO' ? actor.id : null,
    });
  }

  async entregaSugerida(ordenId: string): Promise<EntregaSugerida> {
    const base = await this.tiempos.baseEntrega(ordenId);
    const listo = instanteDeEntrega(base, new Date());
    return {
      fecha: listo ? await this.proximoDia.desde(listo) : null,
      ordenes: base?.ordenes ?? 0,
    };
  }
}
