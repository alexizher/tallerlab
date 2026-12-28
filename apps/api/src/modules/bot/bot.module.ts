import { Module } from '@nestjs/common';
import { enlaceChatTelegram } from '../../shared/infrastructure/config/emulador.js';
import { ENV, type Env } from '../../shared/infrastructure/config/env.js';
import { ContextoTaller } from '../../shared/infrastructure/taller/contexto-taller.js';
import { AgendaModule } from '../agenda/agenda.module.js';
import { NotificacionesModule } from '../notificaciones/notificaciones.module.js';
import { OrdenesModule } from '../ordenes/ordenes.module.js';
import { AtenderBot } from './application/atender-bot.js';
import { CitasPorBot } from './application/citas-por-bot.js';
import { EstadoPorBot } from './application/estado-por-bot.js';
import { RepuestosPorBot } from './application/repuestos-por-bot.js';
import { ReservarPorBot } from './application/reservar-por-bot.js';
import { SesionBot } from './application/sesion-bot.js';
import { TalleresCercanos } from './application/talleres-cercanos.js';
import { VincularPorCorreo } from './application/vincular-por-correo.js';
import { AJUSTES_BOT, type AjustesBot, EJECUTOR_EN_TALLER } from './domain/puertos.js';
import { WebhookTelegramController } from './http/webhook-telegram.controller.js';
import { ConfigurarBot } from './infrastructure/configurar-bot.js';

/** Conversación con el bot de Telegram. Los avisos que salen solos están en notificaciones. */
@Module({
  imports: [NotificacionesModule, OrdenesModule, AgendaModule],
  controllers: [WebhookTelegramController],
  providers: [
    { provide: EJECUTOR_EN_TALLER, useValue: ContextoTaller },
    {
      provide: AJUSTES_BOT,
      inject: [ENV],
      useFactory: (env: Env): AjustesBot => ({
        enlaceChat: (codigo) => enlaceChatTelegram(env, codigo),
        pimienta: env.OTP_PEPPER,
      }),
    },
    AtenderBot,
    SesionBot,
    ReservarPorBot,
    VincularPorCorreo,
    EstadoPorBot,
    RepuestosPorBot,
    CitasPorBot,
    TalleresCercanos,
    ConfigurarBot,
  ],
})
export class BotModule {}
