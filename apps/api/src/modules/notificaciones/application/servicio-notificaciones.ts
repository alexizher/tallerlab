import { ReintentarEvento } from '../../../shared/domain/reintentar-evento.js';
import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  fechaColombia,
  instanteColombia,
  quedaWhatsapp,
  RELOJ,
  type Reloj,
  type ConsultaPlan,
  PLAN_DEL_TALLER,
} from '../../../shared/domain/index.js';
import type { Mensaje } from '../domain/mensajes.js';
import {
  type Canal,
  CANALES,
  type CanalNotificacion,
  type Destinatario,
  REGISTRO_NOTIFICACIONES,
  type RegistroNotificaciones,
  type ResultadoEnvio,
} from '../domain/puertos.js';
import { ventanaWhatsAppAbierta } from '../domain/ventana-whatsapp.js';

/** Canales para un enlace que se manda una sola vez, en orden de preferencia. */
const CANALES_CON_ENLACE = ['WHATSAPP', 'CORREO'] as const;

/**
 * Entrega un aviso por todos los canales que aplican. WhatsApp solo dentro de
 * la ventana de 24 h (gratis); fuera de ella el aviso sale por push y correo.
 * Los canales que el cliente apagó en su perfil no se usan.
 */
@Injectable()
export class ServicioNotificaciones {
  private readonly logger = new Logger(ServicioNotificaciones.name);

  constructor(
    @Inject(CANALES) private readonly canales: readonly CanalNotificacion[],
    @Inject(REGISTRO_NOTIFICACIONES) private readonly registro: RegistroNotificaciones,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(PLAN_DEL_TALLER) private readonly plan: ConsultaPlan,
  ) {}

  /** Lanza error si algún canal falló, para que el outbox reintente solo esos. */
  async notificar(
    eventoId: string,
    tipo: string,
    destinatario: Destinatario,
    mensaje: Mensaje,
    soloCanal?: Canal,
  ): Promise<void> {
    const fallidos: string[] = [];
    let esperaMs = 0;
    for (const canal of this.canales) {
      if (soloCanal && soloCanal !== canal.canal) continue;
      if (!destinatario.avisos[canal.canal]) continue;
      if (!(await this.disponible(canal.canal, destinatario))) continue;
      if (await this.registro.yaEnviada(eventoId, canal.canal, destinatario.usuarioId)) continue;
      const resultado = await this.entregar(canal, eventoId, tipo, destinatario, mensaje);
      if (typeof resultado === 'object') {
        fallidos.push(resultado.error);
        esperaMs = Math.max(esperaMs, resultado.esperaMs);
      }
    }
    if (fallidos.length > 0) {
      throw new ReintentarEvento(`Canales con error: ${fallidos.join('; ')}`, esperaMs);
    }
  }

  /**
   * Un solo mensaje: WhatsApp si la ventana está abierta y, si no sale por ahí, correo. Lanza
   * error solo si ningún canal pudo y alguno falló, para que el outbox reintente.
   */
  async notificarPorUnCanal(
    eventoId: string,
    tipo: string,
    destinatario: Destinatario,
    mensaje: Mensaje,
  ): Promise<void> {
    const enviada = (canal: Canal) =>
      this.registro.yaEnviada(eventoId, canal, destinatario.usuarioId);
    for (const canal of CANALES_CON_ENLACE) if (await enviada(canal)) return;

    const canales = CANALES_CON_ENLACE.filter((canal) => destinatario.avisos[canal]);
    const fallidos: string[] = [];
    for (const elegido of canales) {
      const canal = this.canales.find((c) => c.canal === elegido);
      if (!canal || !(await this.disponible(canal.canal, destinatario))) continue;
      const resultado = await this.entregar(canal, eventoId, tipo, destinatario, mensaje);
      if (resultado === 'ENVIADO') return;
      if (typeof resultado === 'object') fallidos.push(resultado.error);
    }
    if (fallidos.length > 0) throw new Error(`Canales con error: ${fallidos.join('; ')}`);
  }

  /** WhatsApp exige la ventana abierta y cupo del plan; al agotarse, el aviso sale por los demás. */
  private async disponible(canal: Canal, destinatario: Destinatario): Promise<boolean> {
    if (canal !== 'WHATSAPP') return true;
    return (
      ventanaWhatsAppAbierta(destinatario.ultimoMensajeWhatsappEn, this.reloj.ahora()) &&
      (await this.quedaCupoWhatsapp())
    );
  }

  /** Envía por un canal y deja constancia del resultado. */
  private async entregar(
    canal: CanalNotificacion,
    eventoId: string,
    tipo: string,
    destinatario: Destinatario,
    mensaje: Mensaje,
  ): Promise<ResultadoEnvio | { readonly error: string; readonly esperaMs: number }> {
    const entrada = {
      eventoId,
      usuarioId: destinatario.usuarioId,
      canal: canal.canal,
      tipo,
      mensaje: { ...mensaje, ruta: mensaje.rutaRegistro ?? mensaje.ruta },
    };
    let resultado: ResultadoEnvio;
    try {
      resultado = await canal.enviar(destinatario, mensaje);
    } catch (error) {
      const detalle = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Aviso ${tipo} por ${canal.canal} falló: ${detalle}`);
      await this.registro.registrar({ ...entrada, error: detalle });
      return {
        error: `${canal.canal}: ${detalle}`,
        esperaMs: error instanceof ReintentarEvento ? error.esperaMs : 0,
      };
    }
    if (resultado === 'ENVIADO') await this.registro.registrar({ ...entrada, error: null });
    return resultado;
  }

  private async quedaCupoWhatsapp(): Promise<boolean> {
    const inicioDeMes = instanteColombia(
      `${fechaColombia(this.reloj.ahora()).slice(0, 8)}01`,
      '00:00',
    );
    const enviados = await this.registro.whatsappEnviadosDesde(inicioDeMes);
    return quedaWhatsapp(await this.plan.actual(), enviados);
  }
}
