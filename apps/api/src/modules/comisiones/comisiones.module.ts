import { Module } from '@nestjs/common';
import { OrdenesModule } from '../ordenes/ordenes.module.js';
import { COMISIONES } from './domain/comisiones.js';
import { ComisionesController } from './http/comisiones.controller.js';
import { PrismaComisiones } from './infrastructure/prisma-comisiones.js';

@Module({
  imports: [OrdenesModule],
  controllers: [ComisionesController],
  providers: [{ provide: COMISIONES, useClass: PrismaComisiones }],
})
export class ComisionesModule {}
