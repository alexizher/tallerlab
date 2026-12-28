import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { cerrarDia, consultaReservas, type DiaCerrado } from '@tallerlab/contracts';
import type { z } from 'zod';
import { Publico, Roles } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { DiasCerrados } from '../application/dias-cerrados.js';

@Controller('dias-cerrados')
export class DiasCerradosController {
  constructor(private readonly dias: DiasCerrados) {}

  /** Público: el cliente ve qué días no atiende el taller antes de entrar. */
  @Publico()
  @Get()
  listar(
    @Query(new ZodValidationPipe(consultaReservas)) q: z.infer<typeof consultaReservas>,
  ): Promise<DiaCerrado[]> {
    return this.dias.listar(q.desde, q.hasta);
  }

  @Roles('ADMIN', 'RECEPCION', 'MECANICO')
  @Post()
  async cerrar(@Body(new ZodValidationPipe(cerrarDia)) body: z.infer<typeof cerrarDia>) {
    const r = await this.dias.cerrar(body.fecha, body.motivo);
    if (!r.ok) throw new BadRequestException('Domingos y festivos ya están cerrados');
  }

  @Roles('ADMIN', 'RECEPCION', 'MECANICO')
  @Delete(':fecha')
  @HttpCode(204)
  async abrir(@Param('fecha', new ZodValidationPipe(cerrarDia.shape.fecha)) fecha: string) {
    await this.dias.abrir(fecha);
  }
}
