import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { type FallaConocida, nuevaFallaConocida } from '@tallerlab/contracts';
import type { z } from 'zod';
import { Roles } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { FallasConocidas } from '../application/fallas-conocidas.js';

@Controller('fallas-conocidas')
export class FallasConocidasController {
  constructor(private readonly fallas: FallasConocidas) {}

  /** Fallas ya vistas en el mismo modelo que la moto indicada. */
  @Get()
  @Roles('ADMIN', 'RECEPCION', 'MECANICO')
  async deMoto(
    @Query(
      'motoId',
      new ParseUUIDPipe({ exceptionFactory: () => new BadRequestException('Indica el vehículo') }),
    )
    motoId: string,
  ): Promise<FallaConocida[]> {
    const resultado = await this.fallas.deMoto(motoId);
    if (!resultado.ok) throw new NotFoundException('Ese vehículo no existe');
    return [...resultado.value];
  }

  @Post()
  @HttpCode(201)
  @Roles('ADMIN', 'MECANICO')
  async registrar(
    @Body(new ZodValidationPipe(nuevaFallaConocida)) dto: z.infer<typeof nuevaFallaConocida>,
  ): Promise<void> {
    const resultado = await this.fallas.registrar(dto);
    if (!resultado.ok) throw new NotFoundException('Esa orden no existe');
  }
}
