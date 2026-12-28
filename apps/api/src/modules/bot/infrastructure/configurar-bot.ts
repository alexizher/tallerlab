import { setTimeout } from 'node:timers/promises';
import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import {
  CLIENTE_TELEGRAM,
  type ClienteTelegram,
  telegramDisponible,
} from '../../notificaciones/index.js';
import { COMANDOS } from '../application/comandos.js';

const INTENTOS = 5;
const ESPERA_MS = 60_000;

/**
 * Al arrancar en producción registra en Telegram el webhook, los comandos y el botón de menú,
 * para que un despliegue con botones nuevos no dependa de un paso manual.
 */
@Injectable()
export class ConfigurarBot implements OnApplicationBootstrap {
  private readonly logger = new Logger(ConfigurarBot.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(CLIENTE_TELEGRAM) private readonly cliente: ClienteTelegram,
  ) {}

  onApplicationBootstrap(): void {
    if (this.env.NODE_ENV !== 'production' || !telegramDisponible(this.env)) return;
    void this.registrar();
  }

  async registrar(esperaMs = ESPERA_MS): Promise<void> {
    const secreto = this.env.TELEGRAM_WEBHOOK_SECRET;
    if (!secreto) return;
    const webhook = new URL('/api/notificaciones/telegram/webhook', this.env.APP_URL).href;
    for (let intento = 1; intento <= INTENTOS; intento++) {
      try {
        await this.cliente.configurar({ webhook, secreto, comandos: COMANDOS });
        this.logger.log('Bot de Telegram configurado.');
        return;
      } catch (error) {
        this.logger.warn(error instanceof Error ? error.message : 'Telegram no aceptó el bot.');
        if (intento < INTENTOS) await setTimeout(esperaMs, undefined, { ref: false });
      }
    }
    this.logger.error('El menú y los botones del bot no quedaron registrados en Telegram.');
  }
}
