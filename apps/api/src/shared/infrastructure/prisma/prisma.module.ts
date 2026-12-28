import { PERIODOS_PAGADOS } from '../../domain/estado-taller.js';
import { PLAN_DEL_TALLER } from '../../domain/plan.js';
import { Global, Module } from '@nestjs/common';
import { PrismaPlataforma } from './prisma-plataforma.service.js';
import { PlanDelTaller } from '../taller/plan-del-taller.js';
import { PrismaPeriodosPagados } from '../taller/prisma-periodos-pagados.js';
import { UrlAppTaller } from '../taller/url-app-taller.js';
import { ListarTalleres } from '../taller/listar-talleres.js';
import { RelojModule } from '../reloj.module.js';
import { PrismaTaller, proveedorPrismaTaller } from './prisma-taller.service.js';

@Global()
@Module({
  imports: [RelojModule],
  providers: [
    { provide: PLAN_DEL_TALLER, useExisting: PlanDelTaller },
    { provide: PERIODOS_PAGADOS, useClass: PrismaPeriodosPagados },
    PrismaPlataforma,
    proveedorPrismaTaller,
    ListarTalleres,
    PlanDelTaller,
    UrlAppTaller,
  ],
  exports: [
    PLAN_DEL_TALLER,
    PERIODOS_PAGADOS,
    PrismaPlataforma,
    PrismaTaller,
    ListarTalleres,
    PlanDelTaller,
    UrlAppTaller,
  ],
})
export class PrismaModule {}
