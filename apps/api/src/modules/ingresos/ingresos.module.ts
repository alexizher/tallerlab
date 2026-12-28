import { Module } from '@nestjs/common';
import { CAJA_DIARIA } from './domain/caja-repositorio.js';
import { CajaController } from './http/caja.controller.js';
import { PrismaCaja } from './infrastructure/prisma-caja.js';
import { INGRESOS } from './domain/puertos.js';
import { IngresosController } from './http/ingresos.controller.js';
import { PrismaIngresos } from './infrastructure/prisma-ingresos.js';

@Module({
  controllers: [IngresosController, CajaController],
  providers: [
    { provide: INGRESOS, useClass: PrismaIngresos },
    { provide: CAJA_DIARIA, useClass: PrismaCaja },
  ],
})
export class IngresosModule {}
