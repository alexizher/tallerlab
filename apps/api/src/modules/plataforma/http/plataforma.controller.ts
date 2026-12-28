import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  Post,
  Query,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  CODIGO_REGISTRO_INVALIDO,
  confirmarRegistroTaller,
  type ConfirmarRegistroTaller,
  type CatalogoPublico,
  type PlanPublico,
  registroTaller,
  type RegistroIniciado,
  type RegistroTaller,
  REGISTRO_SATURADO,
  SLUG_NO_DISPONIBLE,
  type SlugDisponible,
  type TallerCreado,
} from '@tallerlab/contracts';
import type { Request } from 'express';
import { z } from 'zod';
import { Publico } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { ConTurnstile } from '../../../shared/infrastructure/http/turnstile.js';
import { limiteAuthPorMinuto } from '../../../shared/infrastructure/http/limite-auth.js';
import { ConfirmarRegistro } from '../application/confirmar-registro.js';
import { ConsultarSlug } from '../application/consultar-slug.js';
import { CATALOGO_PLATAFORMA, type CatalogoPlataforma } from '../domain/catalogo-plataforma.js';
import { IniciarRegistro } from '../application/iniciar-registro.js';

const LIMITE_REGISTRO = { default: { limit: () => limiteAuthPorMinuto(), ttl: 60_000 } };
const LIMITE_CONSULTA = { default: { limit: 30, ttl: 60_000 } };

const consultaSlug = z.object({ slug: z.string().max(100) });

/** Rutas de la plataforma, sin taller: el alta de un taller nuevo y los planes. */
@Controller('plataforma')
@Publico()
export class PlataformaController {
  constructor(
    private readonly slugs: ConsultarSlug,
    private readonly iniciar: IniciarRegistro,
    private readonly confirmar: ConfirmarRegistro,
    @Inject(CATALOGO_PLATAFORMA) private readonly catalogo: CatalogoPlataforma,
  ) {}

  @Get('planes')
  async planes(): Promise<PlanPublico[]> {
    return (await this.catalogo.publico()).planes;
  }

  /** Planes y condiciones de la prueba, para la landing y el registro. */
  @Get('catalogo')
  datosCatalogo(): Promise<CatalogoPublico> {
    return this.catalogo.publico();
  }

  @Get('slug-disponible')
  @Throttle(LIMITE_CONSULTA)
  slugDisponible(
    @Query(new ZodValidationPipe(consultaSlug)) { slug }: z.infer<typeof consultaSlug>,
  ): Promise<SlugDisponible> {
    return this.slugs.ejecutar(slug);
  }

  @Post('registro')
  @ConTurnstile('/plataforma/registro')
  @HttpCode(202)
  @Throttle(LIMITE_REGISTRO)
  async registro(
    @Body(new ZodValidationPipe(registroTaller)) dto: RegistroTaller,
    @Req() req: Request,
  ): Promise<RegistroIniciado> {
    const resultado = await this.iniciar.ejecutar({ ...dto, ...(req.ip ? { ip: req.ip } : {}) });
    if (!resultado.ok) {
      if (resultado.error === 'REGISTRO_SATURADO') {
        throw new HttpException(
          {
            statusCode: 429,
            code: REGISTRO_SATURADO,
            message: 'Hay muchos registros ahora. Intenta de nuevo en un rato.',
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      if (resultado.error === 'SLUG_NO_DISPONIBLE') {
        throw new ConflictException({
          statusCode: 409,
          code: SLUG_NO_DISPONIBLE,
          message: 'Ese nombre de taller ya está en uso. Prueba con otro.',
        });
      }
      throw new BadRequestException({
        statusCode: 400,
        code: 'SLUG_INVALIDO',
        message: 'Ese nombre de taller no es válido.',
      });
    }
    return {
      token: resultado.value.token,
      mensaje: 'Te enviamos un código al correo. Vence en 30 minutos.',
    };
  }

  @Post('registro/confirmar')
  @ConTurnstile('/plataforma/registro/confirmar')
  @HttpCode(201)
  @Throttle(LIMITE_REGISTRO)
  async confirmarRegistro(
    @Body(new ZodValidationPipe(confirmarRegistroTaller)) dto: ConfirmarRegistroTaller,
    @Req() req: Request,
  ): Promise<TallerCreado> {
    const resultado = await this.confirmar.ejecutar({ ...dto, ...(req.ip ? { ip: req.ip } : {}) });
    if (resultado.ok) return resultado.value;
    switch (resultado.error) {
      case 'SLUG_NO_DISPONIBLE':
        throw new ConflictException({
          statusCode: 409,
          code: SLUG_NO_DISPONIBLE,
          message: 'Alguien tomó ese nombre de taller mientras confirmabas. Empieza de nuevo.',
        });
      case 'CUENTA_NO_APTA':
        throw new ConflictException('Ese correo no puede crear un taller.');
      case 'CODIGO_BLOQUEADO':
        throw new UnauthorizedException({
          statusCode: 401,
          code: CODIGO_REGISTRO_INVALIDO,
          message: 'Ese código ya no sirve. Empieza de nuevo para recibir otro.',
        });
      default:
        throw new UnauthorizedException({
          statusCode: 401,
          code: CODIGO_REGISTRO_INVALIDO,
          message: 'El código no es correcto o venció.',
        });
    }
  }
}
