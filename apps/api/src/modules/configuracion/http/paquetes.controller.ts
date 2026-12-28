import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { actualizarPaquete, crearPaquete, type PaqueteServicio } from '@tallerlab/contracts';
import type { z } from 'zod';
import { esPersonal, type UsuarioAutenticado } from '../../../shared/domain/index.js';
import { Publico, Roles, UsuarioActual } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { Paquetes } from '../application/paquetes.js';
import type { PaqueteVista } from '../domain/puertos.js';
import { errorHttp } from './errores.js';

function aRespuesta(p: PaqueteVista): PaqueteServicio {
  return { ...p, revisiones: [...p.revisiones], repuestos: [...p.repuestos] };
}

@Controller('paquetes')
export class PaquetesController {
  constructor(private readonly paquetes: Paquetes) {}

  /** Los activos, sin sesión: la agenda pública los muestra antes de pedir datos. */
  @Get('publicos')
  @Publico()
  async publicos(): Promise<PaqueteServicio[]> {
    return (await this.paquetes.listar(true)).map(aRespuesta);
  }

  /** El personal ve todos; el cliente solo los activos, para reservar. */
  @Get()
  async listar(@UsuarioActual() usuario: UsuarioAutenticado): Promise<PaqueteServicio[]> {
    const lista = await this.paquetes.listar(!esPersonal(usuario));
    return lista.map(aRespuesta);
  }

  @Post()
  @Roles('ADMIN', 'MECANICO')
  async crear(
    @Body(new ZodValidationPipe(crearPaquete)) dto: z.infer<typeof crearPaquete>,
  ): Promise<PaqueteServicio> {
    const resultado = await this.paquetes.crear(dto);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return aRespuesta(resultado.value);
  }

  @Patch(':id')
  @Roles('ADMIN', 'MECANICO')
  async actualizar(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(actualizarPaquete)) dto: z.infer<typeof actualizarPaquete>,
  ): Promise<PaqueteServicio> {
    const resultado = await this.paquetes.actualizar(id, dto);
    if (!resultado.ok) throw errorHttp(resultado.error);
    return aRespuesta(resultado.value);
  }
}
