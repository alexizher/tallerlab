import { setTimeout } from 'node:timers/promises';
import { Inject, Injectable } from '@nestjs/common';
import { ReintentarEvento } from '../../../shared/domain/reintentar-evento.js';
import { TELEGRAM_CUENTAS, type TelegramCuentas } from '../../../shared/domain/telegram-cuentas.js';
import { ENV } from '../../../shared/infrastructure/config/env.js';
import { UrlAppTaller } from '../../../shared/infrastructure/taller/url-app-taller.js';
import type { BotonAviso, Mensaje } from '../domain/mensajes.js';
import type { CanalNotificacion, Destinatario, ResultadoEnvio } from '../domain/puertos.js';
import {
  type BotonBot,
  CLIENTE_TELEGRAM,
  type ClienteTelegram,
  type ConfiguracionTelegram,
  sinEnlaces,
  telegramDisponible,
} from '../domain/telegram.js';

@Injectable()
export class CanalTelegram implements CanalNotificacion {
  readonly canal = 'TELEGRAM' as const;

  constructor(
    @Inject(ENV) private readonly env: ConfiguracionTelegram,
    @Inject(CLIENTE_TELEGRAM) private readonly cliente: Pick<ClienteTelegram, 'enviar'>,
    @Inject(TELEGRAM_CUENTAS)
    private readonly cuentas: Pick<TelegramCuentas, 'reservar' | 'pausar' | 'bloquear'>,
    @Inject(UrlAppTaller) private readonly urlApp: Pick<UrlAppTaller, 'base'>,
  ) {}

  async enviar({ usuarioId }: Destinatario, mensaje: Mensaje): Promise<ResultadoEnvio> {
    if (!telegramDisponible(this.env)) return 'NO_APLICA';
    let reserva = await this.cuentas.reservar(usuarioId);
    if (reserva.tipo === 'ESPERAR' && reserva.esperaMs <= 1_000) {
      await setTimeout(reserva.esperaMs);
      reserva = await this.cuentas.reservar(usuarioId);
    }
    if (reserva.tipo === 'SIN_CHAT') return 'NO_APLICA';
    if (reserva.tipo === 'ESPERAR')
      throw new ReintentarEvento('El bot de Telegram está en pausa.', reserva.esperaMs);

    const base = await this.urlApp.base();
    const enlace = `${base}${mensaje.ruta}`;
    // sendMessage admite hasta 4096 caracteres. Conserva la URL aunque la descripción sea larga.
    const texto = Array.from(sinEnlaces(`${mensaje.titulo}\n${mensaje.cuerpo}`))
      .slice(0, Math.max(0, 4095 - enlace.length))
      .join('');
    const respuesta = await this.cliente.enviar(
      reserva.chatId,
      `${texto}\n${enlace}`,
      (mensaje.botones ?? []).map((boton) => aBotonBot(boton, base)),
    );

    if (respuesta.tipo === 'BLOQUEADO') {
      await this.cuentas.bloquear(usuarioId, reserva.chatId, reserva.vinculo);
      return 'NO_APLICA';
    }
    if (respuesta.tipo === 'REINTENTAR') {
      await this.cuentas.pausar(respuesta.esperaMs);
      throw new ReintentarEvento('Telegram pidió aplazar el envío.', respuesta.esperaMs);
    }
    return 'ENVIADO';
  }
}

function aBotonBot(boton: BotonAviso, base: string): BotonBot {
  return 'accion' in boton
    ? boton
    : { texto: boton.texto, url: `${base}${boton.ruta}`, dentro: true };
}
