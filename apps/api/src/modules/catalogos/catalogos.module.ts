import { Module } from '@nestjs/common';
import { ConsultarCatalogos } from './application/consultar-catalogos.js';
import { CATALOGOS_REPOSITORIO } from './domain/puertos.js';
import { CatalogosController } from './http/catalogos.controller.js';
import { PrismaCatalogos } from './infrastructure/prisma-catalogos.js';

@Module({
  controllers: [CatalogosController],
  providers: [{ provide: CATALOGOS_REPOSITORIO, useClass: PrismaCatalogos }, ConsultarCatalogos],
})
export class CatalogosModule {}
