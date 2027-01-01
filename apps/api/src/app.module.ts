import { type MiddlewareConsumer, Module, type NestModule, RequestMethod } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CobrosModule } from './modules/cobros/cobros.module.js';
import { CatalogosModule } from './modules/catalogos/catalogos.module.js';
import { ConfiguracionModule } from './modules/configuracion/configuracion.module.js';
import { AlmacenModule } from './shared/infrastructure/almacen/almacen.module.js';
import { AgendaModule } from './modules/agenda/agenda.module.js';
import { IngresosModule } from './modules/ingresos/ingresos.module.js';
import { TiemposModule } from './modules/tiempos/tiempos.module.js';
import { ComisionesModule } from './modules/comisiones/comisiones.module.js';
import { InventarioModule } from './modules/inventario/inventario.module.js';
import { MantenimientoModule } from './modules/mantenimiento/mantenimiento.module.js';
import { PlataformaModule } from './modules/plataforma/plataforma.module.js';
import { OrdenesModule } from './modules/ordenes/ordenes.module.js';
import { BotModule } from './modules/bot/bot.module.js';
import { NotificacionesModule } from './modules/notificaciones/notificaciones.module.js';
import { ClientesModule } from './modules/clientes/clientes.module.js';
import { IdentidadModule } from './modules/identidad/identidad.module.js';
import { AuthModule } from './shared/infrastructure/auth/auth.module.js';
import { ConfigModule } from './shared/infrastructure/config/config.module.js';
import { AllExceptionsFilter } from './shared/infrastructure/http/all-exceptions.filter.js';
import { HealthController } from './shared/infrastructure/http/health.controller.js';
import { RegistroController } from './shared/infrastructure/http/registro.controller.js';
import {
  ConfiguracionTurnstileController,
  TurnstileGuard,
} from './shared/infrastructure/http/turnstile.js';
import { RelojModule } from './shared/infrastructure/reloj.module.js';
import { PrismaModule } from './shared/infrastructure/prisma/prisma.module.js';
import { OutboxModule } from './shared/outbox/outbox.module.js';
import { ResolverTallerMiddleware } from './shared/infrastructure/taller/resolver-taller.middleware.js';

const GENERAL_RATE_LIMIT = { ttl: 60_000, limit: 100 };

@Module({
  imports: [
    ConfigModule,
    PrismaModule,
    RelojModule,
    OutboxModule,
    IngresosModule,
    ComisionesModule,
    TiemposModule,
    CatalogosModule,
    CobrosModule,
    ThrottlerModule.forRoot([GENERAL_RATE_LIMIT]),
    AuthModule,
    IdentidadModule,
    PlataformaModule,
    ClientesModule,
    AlmacenModule,
    ConfiguracionModule,
    AgendaModule,
    OrdenesModule,
    InventarioModule,
    NotificacionesModule,
    BotModule,
    MantenimientoModule,
  ],
  controllers: [HealthController, ConfiguracionTurnstileController, RegistroController],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: TurnstileGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule implements NestModule {
  /** Rutas de plataforma sin taller: salud, registro, alta de talleres y webhooks (el cron no pasa por HTTP). */
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(ResolverTallerMiddleware)
      .exclude(
        { path: 'health', method: RequestMethod.ALL },
        { path: 'registro', method: RequestMethod.ALL },
        { path: 'notificaciones/whatsapp/webhook', method: RequestMethod.ALL },
        { path: 'notificaciones/telegram/webhook', method: RequestMethod.POST },
        { path: 'plataforma/*path', method: RequestMethod.ALL },
      )
      .forRoutes({ path: '*path', method: RequestMethod.ALL });
  }
}
