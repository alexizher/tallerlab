import { Body, Controller, Get, Header, Inject, Param, Put, UseGuards } from '@nestjs/common';
import {
  type CambiarCondicionesPrueba,
  cambiarCondicionesPrueba,
  type CambiarPlanCatalogo,
  cambiarPlanCatalogo,
  type CatalogoPanel,
  type PlanTaller,
  planTaller,
} from '@tallerlab/contracts';
import { Publico } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { CATALOGO_PLATAFORMA, type CatalogoPlataforma } from '../domain/catalogo-plataforma.js';
import { AdministradorPlataforma, PanelPlataformaGuard } from './panel-plataforma.guard.js';

@Controller('plataforma/admin/catalogo')
@Publico()
@UseGuards(PanelPlataformaGuard)
export class PanelCatalogoController {
  constructor(@Inject(CATALOGO_PLATAFORMA) private readonly catalogo: CatalogoPlataforma) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  leer(): Promise<CatalogoPanel> {
    return this.catalogo.panel();
  }

  @Put('planes/:plan')
  @Header('Cache-Control', 'no-store')
  async guardarPlan(
    @Param('plan', new ZodValidationPipe(planTaller)) plan: PlanTaller,
    @Body(new ZodValidationPipe(cambiarPlanCatalogo)) cambio: CambiarPlanCatalogo,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<CatalogoPanel> {
    await this.catalogo.guardarPlan(plan, cambio, usuarioId);
    return this.catalogo.panel();
  }

  @Put('prueba')
  @Header('Cache-Control', 'no-store')
  async guardarPrueba(
    @Body(new ZodValidationPipe(cambiarCondicionesPrueba)) cambio: CambiarCondicionesPrueba,
    @AdministradorPlataforma() usuarioId: string,
  ): Promise<CatalogoPanel> {
    await this.catalogo.guardarPrueba(cambio, usuarioId);
    return this.catalogo.panel();
  }
}
