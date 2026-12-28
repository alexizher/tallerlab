import {
  Body,
  Controller,
  Get,
  Header,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type ConsultaCalificaciones,
  consultaCalificaciones,
  type EncuestaPorEnlace,
  type EncuestaRespondida,
  type RespuestaEncuesta,
  respuestaEncuesta,
  type ResumenCalificaciones,
} from '@tallerlab/contracts';
import { Publico, Roles } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { ConsultarCalificaciones } from '../application/consultar-calificaciones.js';
import { ResponderEncuesta } from '../application/responder-encuesta.js';

/** Público, así que no debe servir para probar tokens. */
const LIMITE_ENLACE = { default: { ttl: 60_000, limit: 30 } };

@Controller('calificaciones')
@Roles('ADMIN')
export class CalificacionesController {
  constructor(private readonly calificaciones: ConsultarCalificaciones) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  resumen(
    @Query(new ZodValidationPipe(consultaCalificaciones)) consulta: ConsultaCalificaciones,
  ): Promise<ResumenCalificaciones> {
    return this.calificaciones.ejecutar(consulta);
  }
}

@Controller('publico/encuestas/:token')
@Publico()
@Throttle(LIMITE_ENLACE)
export class EncuestaPorEnlaceController {
  constructor(private readonly encuesta: ResponderEncuesta) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async abrir(@Param('token') token: string): Promise<EncuestaPorEnlace> {
    const resultado = await this.encuesta.abrirEnlace(token);
    if (!resultado.ok) throw enlaceSinUso();
    return resultado.value;
  }

  @Post()
  async responder(
    @Param('token') token: string,
    @Body(new ZodValidationPipe(respuestaEncuesta)) respuesta: RespuestaEncuesta,
  ): Promise<EncuestaRespondida> {
    const resultado = await this.encuesta.porEnlace(token, respuesta);
    // El cuerpo ya se validó: lo único que queda es un enlace usado, vencido o inventado.
    if (!resultado.ok) throw enlaceSinUso();
    return resultado.value;
  }
}

/** Usado, vencido, de otro taller o inventado: la respuesta es la misma. */
function enlaceSinUso(): NotFoundException {
  return new NotFoundException('Este enlace ya se usó o venció');
}
