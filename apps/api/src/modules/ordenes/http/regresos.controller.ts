import {
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import type { RegresoPendiente } from '@tallerlab/contracts';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import { Roles, UsuarioActual } from '../../../shared/infrastructure/auth/decoradores.js';
import { VidaRepuestos } from '../application/vida-repuestos.js';

/** Lo que el taller le dejó dicho al cliente en visitas anteriores. */
@Controller('motos/:motoId/regresos')
@Roles('ADMIN', 'RECEPCION', 'MECANICO')
export class RegresosController {
  constructor(private readonly vidas: VidaRepuestos) {}

  @Get()
  pendientes(
    @Param('motoId', new ParseUUIDPipe()) motoId: string,
  ): Promise<readonly RegresoPendiente[]> {
    return this.vidas.regresosDeMoto(motoId);
  }

  @Post(':lineaId/hecho')
  @HttpCode(204)
  async hecho(
    @Param('motoId', new ParseUUIDPipe()) motoId: string,
    @Param('lineaId', new ParseUUIDPipe()) lineaId: string,
    @UsuarioActual() actor: UsuarioAutenticado,
  ): Promise<void> {
    const resultado = await this.vidas.cerrarRegreso(actor, motoId, lineaId);
    if (resultado.ok) return;
    if (resultado.error === 'PROHIBIDO')
      throw new ForbiddenException('Solo puedes cerrarlo si tienes una orden de este vehículo.');
    throw new NotFoundException('Ese regreso ya no está pendiente.');
  }
}
