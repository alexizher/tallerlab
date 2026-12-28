import { Controller, Get, Header, Inject, Query, Res } from '@nestjs/common';
import {
  type ConsultaIngresos,
  consultaIngresos,
  type ReporteIngresos,
} from '@tallerlab/contracts';
import type { Response } from 'express';
import { type ConsultaPlan, PLAN_DEL_TALLER } from '../../../shared/domain/index.js';
import { Roles } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { finDelDia, inicioDelDia } from '../../../shared/domain/fecha-colombia.js';
import { INGRESOS, type IngresosRepositorio } from '../domain/puertos.js';
import { armarReporte, reporteACsv } from '../domain/reporte.js';

@Controller('ingresos')
export class IngresosController {
  constructor(
    @Inject(INGRESOS) private readonly ingresos: IngresosRepositorio,
    @Inject(PLAN_DEL_TALLER) private readonly plan: ConsultaPlan,
  ) {}

  @Get()
  @Roles('ADMIN')
  @Header('Cache-Control', 'no-store')
  reporte(
    @Query(new ZodValidationPipe(consultaIngresos)) consulta: ConsultaIngresos,
  ): Promise<ReporteIngresos> {
    return this.armar(consulta);
  }

  @Get('csv')
  @Roles('ADMIN')
  async csv(
    @Query(new ZodValidationPipe(consultaIngresos)) consulta: ConsultaIngresos,
    @Res() res: Response,
  ): Promise<void> {
    const reporte = await this.armar(consulta);
    res
      .set({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="ingresos-${consulta.desde}-a-${consulta.hasta}.csv"`,
        'Cache-Control': 'no-store',
      })
      // La marca BOM hace que Excel lea bien las tildes.
      .send(`\uFEFF${reporteACsv(reporte)}`);
  }

  private async armar({ desde, hasta }: ConsultaIngresos): Promise<ReporteIngresos> {
    const fin = finDelDia(hasta);
    const inicio = inicioDelDia(desde);
    const [filas, cobros] = await Promise.all([
      this.ingresos.vendidas(inicio, fin),
      this.ingresos.cobros(inicio, fin),
    ]);
    const reporte = armarReporte(desde, hasta, filas, cobros);
    if (await this.plan.tiene('CAJA_COMPLETA')) return reporte;
    // BASICO ve la caja en resumen: totales por medio, sin el detalle de cada movimiento.
    return { ...reporte, caja: { ...reporte.caja, movimientos: [] } };
  }
}
