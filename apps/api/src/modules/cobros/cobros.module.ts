import { EnviarAvisosPago } from './infrastructure/enviar-avisos-pago.js';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../shared/infrastructure/prisma/prisma.module.js';
import { AlmacenModule } from '../../shared/infrastructure/almacen/almacen.module.js';
import { RelojModule } from '../../shared/infrastructure/reloj.module.js';
import { MantenimientoModule } from '../mantenimiento/mantenimiento.module.js';
import { urlEmulador } from '../../shared/infrastructure/config/emulador.js';
import { ENV, type Env } from '../../shared/infrastructure/config/env.js';
import { PASARELA_PAGO, type PasarelaPago } from './domain/pasarela-pago.js';
import { PasarelaPagoSim } from './infrastructure/pagosim/pasarela-pagosim.js';
import { PasarelaApagada } from './infrastructure/pasarela-apagada.js';
import { CobrosController } from './http/cobros.controller.js';
import { ConfirmacionPagoSimController } from './http/confirmacion-pagosim.controller.js';
import { SERVICIO_CHECKOUT_SUSCRIPCION } from './domain/checkout.js';
import { CheckoutSuscripcion } from './infrastructure/checkout-suscripcion.js';
import { ProgramadorCobros } from './infrastructure/programador-cobros.js';
import { EnviarAvisoSuscripcion } from './application/enviar-aviso-suscripcion.js';
import {
  AVISOS_SUSCRIPCION_REPOSITORIO,
  URL_SUSCRIPCION,
  urlSuscripcionDe,
} from './domain/avisos-suscripcion.js';
import { PrismaAvisosSuscripcion } from './infrastructure/prisma-avisos-suscripcion.js';
import { EnviarRecordatorios } from './infrastructure/enviar-recordatorios.js';
import { ProcesarRenovacion } from './infrastructure/procesar-renovacion.js';

@Module({
  imports: [PrismaModule, AlmacenModule, RelojModule, MantenimientoModule],
  controllers: [CobrosController, ConfirmacionPagoSimController],
  providers: [
    { provide: SERVICIO_CHECKOUT_SUSCRIPCION, useClass: CheckoutSuscripcion },
    ProcesarRenovacion,
    EnviarAvisosPago,
    EnviarRecordatorios,
    EnviarAvisoSuscripcion,
    { provide: AVISOS_SUSCRIPCION_REPOSITORIO, useClass: PrismaAvisosSuscripcion },
    {
      provide: URL_SUSCRIPCION,
      inject: [ENV],
      useFactory: (env: Env) => urlSuscripcionDe(env.APP_URL, env.APP_URL_POR_TALLER),
    },
    ProgramadorCobros,
    {
      provide: PASARELA_PAGO,
      inject: [ENV],
      useFactory: (env: Env): PasarelaPago => {
        if (env.PAYMENTS_PROVIDER === 'off')
          return new PasarelaApagada(env.NODE_ENV === 'production');

        // La configuración de arranque exige estos campos cuando PagoSim está habilitado.
        return new PasarelaPagoSim({
          url: urlEmulador(env, 'pagosim'),
          llavePublica: env.PAGOSIM_PUBLIC_KEY!,
          llavePrivada: env.PAGOSIM_PRIVATE_KEY!,
          prueba: env.PAGOSIM_TEST!,
          urlConfirmacion: new URL(
            '/api/plataforma/cobros/confirmacion',
            env.PAYMENTS_PUBLIC_BASE_URL!,
          ).href,
        });
      },
    },
  ],
  exports: [PASARELA_PAGO],
})
export class CobrosModule {}
