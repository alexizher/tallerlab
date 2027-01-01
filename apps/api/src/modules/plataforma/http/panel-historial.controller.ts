import { type ConsultaHistorialPanel, consultaHistorialPanel } from '@tallerlab/contracts';
import {
  Controller,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Publico } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import {
  HISTORIAL_PANEL_PLATAFORMA,
  type HistorialPanelPlataforma,
  TALLERES_PANEL_PLATAFORMA,
  type TalleresPanelPlataforma,
} from '../domain/panel-plataforma.js';
import { PanelPlataformaGuard } from './panel-plataforma.guard.js';

const consulta = new ZodValidationPipe(consultaHistorialPanel);

/** Historial de un taller por páginas. */
@Controller('plataforma/admin/talleres/:id/historial')
@Publico()
@UseGuards(PanelPlataformaGuard)
export class PanelHistorialController {
  constructor(
    @Inject(TALLERES_PANEL_PLATAFORMA) private readonly talleres: TalleresPanelPlataforma,
    @Inject(HISTORIAL_PANEL_PLATAFORMA) private readonly historial: HistorialPanelPlataforma,
  ) {}

  @Get('cobros')
  @Header('Cache-Control', 'no-store')
  async cobros(
    @Param('id', ParseUUIDPipe) id: string,
    @Query(consulta) { pagina }: ConsultaHistorialPanel,
  ) {
    await this.exigirTaller(id);
    return this.historial.cobros(id, pagina);
  }

  @Get('avisos')
  @Header('Cache-Control', 'no-store')
  async avisos(
    @Param('id', ParseUUIDPipe) id: string,
    @Query(consulta) { pagina }: ConsultaHistorialPanel,
  ) {
    await this.exigirTaller(id);
    return this.historial.avisos(id, pagina);
  }

  @Get('cambios')
  @Header('Cache-Control', 'no-store')
  async cambios(
    @Param('id', ParseUUIDPipe) id: string,
    @Query(consulta) { pagina }: ConsultaHistorialPanel,
  ) {
    await this.exigirTaller(id);
    return this.historial.cambios(id, pagina);
  }

  private async exigirTaller(id: string) {
    if (!(await this.talleres.existe(id))) throw new NotFoundException('El taller no existe.');
  }
}
