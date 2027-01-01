import { Controller, Get, Header, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import {
  consultaTiempos,
  type EntregaSugerida,
  type OrdenDemorada,
  type ReporteTiempos,
} from '@tallerlab/contracts';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import { Roles, UsuarioActual } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { ConsultarTiempos } from '../application/consultar-tiempos.js';

@Controller('tiempos')
export class TiemposController {
  constructor(private readonly tiempos: ConsultarTiempos) {}

  @Get()
  @Roles('ADMIN')
  @Header('Cache-Control', 'no-store')
  reporte(
    @Query(new ZodValidationPipe(consultaTiempos)) { mes }: { mes: string },
  ): Promise<ReporteTiempos> {
    return this.tiempos.reporte(mes);
  }

  @Get('demoradas')
  @Roles('ADMIN', 'RECEPCION', 'MECANICO')
  @Header('Cache-Control', 'no-store')
  demoradas(@UsuarioActual() actor: UsuarioAutenticado): Promise<readonly OrdenDemorada[]> {
    return this.tiempos.demoradas(actor);
  }

  /** Solo mostrador: es quien le da la fecha al cliente. */
  @Get('ordenes/:id/entrega')
  @Roles('ADMIN', 'RECEPCION')
  @Header('Cache-Control', 'no-store')
  entrega(@Param('id', ParseUUIDPipe) id: string): Promise<EntregaSugerida> {
    return this.tiempos.entregaSugerida(id);
  }
}
