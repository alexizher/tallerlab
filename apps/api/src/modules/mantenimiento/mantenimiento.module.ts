import { Module } from '@nestjs/common';
import { RevisarMantenimiento } from './application/revisar-mantenimiento.js';
import { MANTENIMIENTO_REPOSITORIO, TAREA_DIARIA_REPOSITORIO } from './domain/puertos.js';
import { PrismaMantenimiento } from './infrastructure/prisma-mantenimiento.js';
import { PrismaTareaDiaria } from './infrastructure/prisma-tarea-diaria.js';
import { ProgramadorMantenimiento } from './infrastructure/programador-mantenimiento.js';

@Module({
  providers: [
    { provide: MANTENIMIENTO_REPOSITORIO, useClass: PrismaMantenimiento },
    { provide: TAREA_DIARIA_REPOSITORIO, useClass: PrismaTareaDiaria },
    RevisarMantenimiento,
    ProgramadorMantenimiento,
  ],
  exports: [TAREA_DIARIA_REPOSITORIO],
})
export class MantenimientoModule {}
