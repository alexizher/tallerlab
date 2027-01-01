import { Module } from '@nestjs/common';
import { AgendaModule } from '../agenda/agenda.module.js';
import { ConsultarTiempos } from './application/consultar-tiempos.js';
import { TIEMPOS } from './domain/puertos.js';
import { TiemposController } from './http/tiempos.controller.js';
import { PrismaTiempos } from './infrastructure/prisma-tiempos.js';

@Module({
  imports: [AgendaModule],
  controllers: [TiemposController],
  providers: [ConsultarTiempos, { provide: TIEMPOS, useClass: PrismaTiempos }],
})
export class TiemposModule {}
