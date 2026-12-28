import { Injectable } from '@nestjs/common';
import { ESTADO_ORDEN } from '@tallerlab/contracts';
import { ACCION, type BotonBot, type MensajeBot, sinEnlaces } from '../../notificaciones/index.js';
import { ConsultarOrden, ListarOrdenes } from '../../ordenes/index.js';
import { BOTON_MENU } from './comandos.js';
import { enPesos } from './formato.js';
import { type EnTaller, PIDE_VINCULAR, SesionBot } from './sesion-bot.js';

const MAX_ORDENES = 10;

@Injectable()
export class EstadoPorBot {
  constructor(
    private readonly sesion: SesionBot,
    private readonly ordenes: ListarOrdenes,
    private readonly orden: ConsultarOrden,
  ) {}

  async ejecutar(chatId: string): Promise<MensajeBot> {
    const cuenta = await this.sesion.cuenta(chatId);
    if (!cuenta) return PIDE_VINCULAR;
    const abiertas = (await this.sesion.porTaller(cuenta, (en) => this.delTaller(en))).flat();
    if (abiertas.length === 0)
      return { texto: 'No tienes vehículos en el taller en este momento.', botones: [BOTON_MENU] };
    const visibles = abiertas.slice(0, MAX_ORDENES);
    const porAprobar: BotonBot[] = visibles.some((o) => o.esperaAprobacion)
      ? [{ texto: 'Repuestos por aprobar', accion: ACCION.REPUESTOS }]
      : [];
    return {
      texto: visibles.map((o) => o.texto).join('\n\n'),
      botones: [...porAprobar, ...visibles.map((o) => o.boton), BOTON_MENU],
    };
  }

  private async delTaller({ taller, actor }: EnTaller) {
    const ordenes = await this.ordenes.ejecutar(actor);
    const detalles = await Promise.all(ordenes.map((o) => this.orden.resumen(actor, o.id)));
    return ordenes.flatMap((o, i) => {
      const detalle = detalles[i];
      if (!detalle?.ok) return [];
      const lineas = [
        `${o.placa}, orden ${o.numero} en ${sinEnlaces(taller.nombre)}`,
        `${ESTADO_ORDEN[o.estado].cliente}.`,
        `La cuenta va en ${enPesos(detalle.value.total)}.`,
      ];
      const boton: BotonBot = {
        texto: `Ver la orden ${o.numero} (${o.placa})`,
        url: `${taller.url}/mi-moto/orden/${o.id}`,
        dentro: false,
      };
      return [
        {
          texto: lineas.join('\n'),
          boton,
          esperaAprobacion: o.estado === 'ESPERANDO_APROBACION',
        },
      ];
    });
  }
}
