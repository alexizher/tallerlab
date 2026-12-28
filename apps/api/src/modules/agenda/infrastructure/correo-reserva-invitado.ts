import { Inject, Injectable } from '@nestjs/common';
import { ENVIADOR_CORREO, type EnviadorCorreo } from '../../../shared/domain/index.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { UrlAppTaller } from '../../../shared/infrastructure/taller/url-app-taller.js';
import type { AvisoReservaInvitado } from '../domain/puertos.js';
import { VIGENCIA_SOLICITUD_MIN } from '../application/solicitar-reserva-invitado.js';

const NOMBRE_INICIAL = 'Mi taller';

const cuando = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: 'numeric',
  minute: '2-digit',
});

/**
 * Plantillas fijas: nada escrito por el visitante entra al correo, porque llega a una
 * dirección que nadie ha comprobado. Solo el nombre del taller, la fecha y el enlace.
 */
@Injectable()
export class CorreoReservaInvitado implements AvisoReservaInvitado {
  constructor(
    @Inject(ENVIADOR_CORREO) private readonly correo: EnviadorCorreo,
    @Inject(PrismaTaller) private readonly prisma: PrismaTaller,
    private readonly urlApp: UrlAppTaller,
  ) {}

  /** El token va después de "#": el navegador no lo manda al servidor ni queda en registros. */
  async pedirConfirmacion(datos: { email: string; inicio: Date; token: string }): Promise<void> {
    const { taller, responderA } = await this.taller();
    const enlace = `${await this.urlApp.base()}/reservar/confirmar#${datos.token}`;
    await this.correo.enviar({
      para: datos.email,
      asunto: `Confirma tu cita en ${taller}`,
      texto: [
        `Alguien pidió una cita en ${taller} para el ${cuando.format(datos.inicio)} con este correo.`,
        `Para confirmarla abre este enlace. Vence en ${VIGENCIA_SOLICITUD_MIN} minutos y sirve una sola vez:\n${enlace}`,
        'Si no fuiste tú, ignora este correo: sin abrir el enlace no se crea nada.',
      ].join('\n\n'),
      ...(responderA ? { responderA } : {}),
    });
  }

  async enviarSeguimiento(datos: { email: string; inicio: Date; token: string }): Promise<void> {
    const { taller, responderA } = await this.taller();
    const enlace = `${await this.urlApp.base()}/m/${datos.token}`;
    await this.correo.enviar({
      para: datos.email,
      asunto: `Tu cita en ${taller}`,
      texto: [
        `Tu cita en ${taller} quedó para el ${cuando.format(datos.inicio)}.`,
        `Con este enlace ves en qué va tu vehículo, sin crear una cuenta:\n${enlace}`,
        'Quien tenga el enlace puede ver el avance de tu vehículo: no lo compartas.',
      ].join('\n\n'),
      ...(responderA ? { responderA } : {}),
    });
  }

  private async taller(): Promise<{ taller: string; responderA: string | null }> {
    const config = await this.prisma.configuracionTaller.findFirst({
      select: { nombre: true, correoContacto: true },
    });
    return { taller: config?.nombre ?? NOMBRE_INICIAL, responderA: config?.correoContacto ?? null };
  }
}
