import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { actualizarBahia, type Bahia, crearBahia } from '@tallerlab/contracts';
import type { z } from 'zod';
import { Roles } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { Bahias } from '../application/bahias.js';
import { errorHttp } from './errores.js';

@Controller('bahias')
export class BahiasController {
  constructor(private readonly bahias: Bahias) {}

  @Get()
  @Roles('ADMIN', 'RECEPCION', 'MECANICO')
  async listar(): Promise<Bahia[]> {
    return [...(await this.bahias.listar())];
  }

  @Post()
  @Roles('ADMIN')
  async crear(
    @Body(new ZodValidationPipe(crearBahia)) dto: z.infer<typeof crearBahia>,
  ): Promise<Bahia> {
    const resultado = await this.bahias.crear(dto.nombre);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }

  @Patch(':id')
  @Roles('ADMIN')
  async actualizar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(actualizarBahia)) dto: z.infer<typeof actualizarBahia>,
  ): Promise<Bahia> {
    const resultado = await this.bahias.actualizar(id, dto);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return resultado.value;
  }
}
