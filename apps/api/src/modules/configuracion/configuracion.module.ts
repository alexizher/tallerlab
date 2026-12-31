import { Module } from '@nestjs/common';
import { Bahias } from './application/bahias.js';
import { ConfiguracionTaller } from './application/configuracion-taller.js';
import { Paquetes } from './application/paquetes.js';
import { PrimerosPasos } from './application/primeros-pasos.js';
import {
  BAHIA_REPOSITORIO,
  CONFIGURACION_REPOSITORIO,
  PAQUETE_REPOSITORIO,
  PRIMEROS_PASOS_REPOSITORIO,
} from './domain/puertos.js';
import { BahiasController } from './http/bahias.controller.js';
import { ConfiguracionController } from './http/configuracion.controller.js';
import { PaquetesController } from './http/paquetes.controller.js';
import { PrismaBahiaRepositorio } from './infrastructure/prisma-bahia.repositorio.js';
import { PrismaConfiguracionRepositorio } from './infrastructure/prisma-configuracion.repositorio.js';
import { PrismaPaqueteRepositorio } from './infrastructure/prisma-paquete.repositorio.js';
import { PrismaPrimerosPasosRepositorio } from './infrastructure/prisma-primeros-pasos.repositorio.js';

@Module({
  controllers: [ConfiguracionController, BahiasController, PaquetesController],
  providers: [
    { provide: CONFIGURACION_REPOSITORIO, useClass: PrismaConfiguracionRepositorio },
    { provide: BAHIA_REPOSITORIO, useClass: PrismaBahiaRepositorio },
    { provide: PAQUETE_REPOSITORIO, useClass: PrismaPaqueteRepositorio },
    { provide: PRIMEROS_PASOS_REPOSITORIO, useClass: PrismaPrimerosPasosRepositorio },
    ConfiguracionTaller,
    Bahias,
    Paquetes,
    PrimerosPasos,
  ],
  exports: [Bahias, ConfiguracionTaller, Paquetes],
})
export class ConfiguracionModule {}
