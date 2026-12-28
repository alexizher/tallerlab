import {
  Body,
  ConflictException,
  Controller,
  Get,
  Header,
  Inject,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import {
  asignacionComision,
  mesComision,
  tarifaComision,
  type TarifaComision,
} from '@tallerlab/contracts';
import type { Response } from 'express';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import { Roles, UsuarioActual } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { fechaEnColombia } from '../../../shared/domain/fecha-colombia.js';
import { celdaCsv } from '../../../shared/domain/celda-csv.js';
import { AsignarMecanico } from '../../ordenes/index.js';
import { COMISIONES, type ComisionesRepositorio } from '../domain/comisiones.js';

@Controller('comisiones')
export class ComisionesController {
  constructor(
    @Inject(COMISIONES) private readonly comisiones: ComisionesRepositorio,
    private readonly personal: AsignarMecanico,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'MECANICO')
  consultar(
    @Query(new ZodValidationPipe(mesComision)) { mes }: { mes: string },
    @UsuarioActual() actor: UsuarioAutenticado,
  ) {
    return this.comisiones.consultar(mes, actor.rol === 'MECANICO' ? actor.id : undefined);
  }

  @Get('csv')
  @Roles('ADMIN', 'MECANICO')
  async csv(
    @Query(new ZodValidationPipe(mesComision)) consulta: { mes: string },
    @UsuarioActual() actor: UsuarioAutenticado,
    @Res() res: Response,
  ): Promise<void> {
    const reporte = await this.consultar(consulta, actor);
    const filas = [
      ['Fecha', 'Orden', 'Mecánico', 'Servicio', 'Movimiento', 'Mano de obra', 'Comisión'],
      ...reporte.movimientos.map((m) => [
        fechaEnColombia(new Date(m.fecha)),
        m.numeroOrden,
        m.mecanico,
        m.descripcion,
        m.tipo,
        m.manoObra,
        m.comision,
      ]),
    ];
    res
      .set({
        'Cache-Control': 'no-store',
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="comisiones-${reporte.mes}.csv"`,
      })
      .send(`\uFEFF${filas.map((f) => f.map(celdaCsv).join(',')).join('\r\n')}\r\n`);
  }

  @Post('liquidar')
  @Roles('ADMIN')
  async liquidar(
    @Body(new ZodValidationPipe(mesComision)) { mes }: { mes: string },
    @UsuarioActual() actor: UsuarioAutenticado,
  ) {
    if (mes >= fechaEnColombia(new Date()).slice(0, 7)) {
      throw new ConflictException('Solo se pueden liquidar meses terminados.');
    }
    const resultado = await this.comisiones.liquidar(mes, actor.id);
    if (!resultado.ok) throw new ConflictException('Este mes ya fue liquidado.');
    return resultado.value;
  }

  @Get('tarifas')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN')
  async tarifas() {
    return this.comisiones.tarifas(await this.personal.mecanicos());
  }

  @Put('tarifas/:mecanicoId')
  @Roles('ADMIN')
  async guardarTarifa(
    @Param('mecanicoId', ParseUUIDPipe) mecanicoId: string,
    @Body(new ZodValidationPipe(tarifaComision)) tarifa: TarifaComision,
  ) {
    await this.validarMecanico(mecanicoId);
    await this.comisiones.guardarTarifa(mecanicoId, tarifa);
    return tarifa;
  }

  @Get('mecanicos')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'RECEPCION')
  mecanicos() {
    return this.personal.mecanicos();
  }

  @Get('ordenes/:ordenId')
  @Header('Cache-Control', 'no-store')
  @Roles('ADMIN', 'RECEPCION')
  async asignaciones(@Param('ordenId', ParseUUIDPipe) ordenId: string) {
    const asignaciones = await this.comisiones.asignaciones(ordenId);
    if (!asignaciones) throw new NotFoundException('La orden no existe.');
    return asignaciones;
  }

  @Put('ordenes/:ordenId/lineas/:lineaId')
  @Roles('ADMIN', 'RECEPCION')
  async asignar(
    @Param('ordenId', ParseUUIDPipe) ordenId: string,
    @Param('lineaId', ParseUUIDPipe) lineaId: string,
    @Body(new ZodValidationPipe(asignacionComision)) asignacion: { mecanicoId: string | null },
  ) {
    if (asignacion.mecanicoId) await this.validarMecanico(asignacion.mecanicoId);
    const resultado = await this.comisiones.asignar(ordenId, lineaId, asignacion.mecanicoId);
    if (!resultado.ok) {
      if (resultado.error === 'ORDEN_CERRADA')
        throw new ConflictException('La orden está cerrada.');
      throw new NotFoundException('La línea de mano de obra no existe.');
    }
    return asignacion;
  }

  private async validarMecanico(mecanicoId: string): Promise<void> {
    if (!(await this.personal.mecanicos()).some((m) => m.id === mecanicoId)) {
      throw new NotFoundException('El mecánico no pertenece al personal asignable del taller.');
    }
  }
}
