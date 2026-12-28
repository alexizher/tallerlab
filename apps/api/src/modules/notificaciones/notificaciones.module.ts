import { RecordarCitaSuscriptor } from './infrastructure/recordar-cita.suscriptor.js';
import { TelegramInternoSuscriptor } from './infrastructure/telegram-interno.suscriptor.js';
import { TALLERES_TELEGRAM } from '../../shared/domain/talleres-telegram.js';
import { PrismaTalleresTelegram } from '../../shared/infrastructure/prisma/prisma-talleres-telegram.js';
import { TELEGRAM_CUENTAS } from '../../shared/domain/telegram-cuentas.js';
import { PrismaTelegram } from '../../shared/infrastructure/prisma/prisma-telegram.js';
import { CLIENTE_TELEGRAM } from './domain/telegram.js';
import { TelegramController } from './http/telegram.controller.js';
import { CanalTelegram } from './infrastructure/canal-telegram.js';
import { ClienteBotTelegram } from './infrastructure/cliente-telegram.js';
import { PlantillasCorreo } from './application/plantillas-correo.js';
import { PLANTILLAS_REPOSITORIO } from './domain/plantillas-repositorio.js';
import { PlantillasCorreoController } from './http/plantillas-correo.controller.js';
import { PrismaPlantillasCorreo } from './infrastructure/prisma-plantillas-correo.js';
import { IdentidadModule } from '../identidad/identidad.module.js';
import { ConsultarPendientes } from './application/consultar-pendientes.js';
import { PENDIENTES_REPOSITORIO } from './domain/pendientes.js';
import { PrismaPendientes } from './infrastructure/prisma-pendientes.js';
import { Module } from '@nestjs/common';
import { RegistrarMensajeWhatsApp } from './application/registrar-mensaje-whatsapp.js';
import { ServicioNotificaciones } from './application/servicio-notificaciones.js';
import {
  CANALES,
  CONTACTO_TALLER,
  DIRECTORIO_NOTIFICACIONES,
  REGISTRO_NOTIFICACIONES,
  SUSCRIPCIONES_PUSH,
  VENTANAS_WHATSAPP,
} from './domain/puertos.js';
import { NotificacionesController } from './http/notificaciones.controller.js';
import { AvisarAnticipoSuscriptor } from './infrastructure/avisar-anticipo.suscriptor.js';
import { AvisarCalificacionBajaSuscriptor } from './infrastructure/avisar-calificacion-baja.suscriptor.js';
import { AvisarStockBajoSuscriptor } from './infrastructure/avisar-stock-bajo.suscriptor.js';
import { EnviarEncuestaSuscriptor } from './infrastructure/enviar-encuesta.suscriptor.js';
import { CanalCorreo } from './infrastructure/canal-correo.js';
import { CanalPush } from './infrastructure/canal-push.js';
import { CanalWhatsApp } from './infrastructure/canal-whatsapp.js';
import { NotificarClienteSuscriptor } from './infrastructure/notificar-cliente.suscriptor.js';
import { PrismaNotificaciones } from './infrastructure/prisma-notificaciones.js';

@Module({
  imports: [IdentidadModule],
  controllers: [NotificacionesController, PlantillasCorreoController, TelegramController],
  exports: [
    ServicioNotificaciones,
    REGISTRO_NOTIFICACIONES,
    PlantillasCorreo,
    TELEGRAM_CUENTAS,
    TALLERES_TELEGRAM,
    CLIENTE_TELEGRAM,
  ],
  providers: [
    ConsultarPendientes,
    PlantillasCorreo,
    { provide: PLANTILLAS_REPOSITORIO, useClass: PrismaPlantillasCorreo },
    { provide: PENDIENTES_REPOSITORIO, useClass: PrismaPendientes },
    PrismaNotificaciones,
    { provide: DIRECTORIO_NOTIFICACIONES, useExisting: PrismaNotificaciones },
    { provide: REGISTRO_NOTIFICACIONES, useExisting: PrismaNotificaciones },
    { provide: VENTANAS_WHATSAPP, useExisting: PrismaNotificaciones },
    { provide: SUSCRIPCIONES_PUSH, useExisting: PrismaNotificaciones },
    { provide: CONTACTO_TALLER, useExisting: PrismaNotificaciones },
    CanalPush,
    CanalCorreo,
    CanalWhatsApp,
    CanalTelegram,
    { provide: TELEGRAM_CUENTAS, useClass: PrismaTelegram },
    { provide: TALLERES_TELEGRAM, useClass: PrismaTalleresTelegram },
    { provide: CLIENTE_TELEGRAM, useClass: ClienteBotTelegram },
    {
      provide: CANALES,
      useFactory: (
        push: CanalPush,
        correo: CanalCorreo,
        whatsapp: CanalWhatsApp,
        telegram: CanalTelegram,
      ) => [push, correo, whatsapp, telegram],
      inject: [CanalPush, CanalCorreo, CanalWhatsApp, CanalTelegram],
    },
    ServicioNotificaciones,
    RegistrarMensajeWhatsApp,
    TelegramInternoSuscriptor,
    RecordarCitaSuscriptor,
    NotificarClienteSuscriptor,
    AvisarStockBajoSuscriptor,
    AvisarAnticipoSuscriptor,
    AvisarCalificacionBajaSuscriptor,
    EnviarEncuestaSuscriptor,
  ],
})
export class NotificacionesModule {}
