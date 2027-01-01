import { Body, Controller, HttpCode, Logger, Post, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { eventoWeb } from '@tallerlab/contracts';
import type { Request } from 'express';
import type { z } from 'zod';
import { Publico } from '../auth/decoradores.js';
import { tallerDe } from './registro-peticiones.js';
import { ZodValidationPipe } from './zod-validation.pipe.js';

const MAX_NAVEGADOR = 200;
/** Por IP: todo el personal de un taller suele salir por la misma. */
const EVENTOS_POR_MINUTO = 300;

/** Páginas abiertas y errores del navegador, que la API no ve por sí sola. */
@Controller('registro')
@Publico()
export class RegistroController {
  private readonly logger = new Logger('Interaccion');

  @Post()
  @HttpCode(204)
  @Throttle({ default: { ttl: 60_000, limit: EVENTOS_POR_MINUTO } })
  registrar(
    @Body(new ZodValidationPipe(eventoWeb)) { tipo, ...datos }: z.infer<typeof eventoWeb>,
    @Req() req: Request,
  ): void {
    const taller = tallerDe(req);
    if (tipo === 'pagina') {
      this.logger.log({ evento: 'pagina', taller, ...datos });
      return;
    }
    // PagoSim valida la tarjeta en el navegador: sin esta línea el rechazo no deja rastro.
    if (tipo === 'tarjeta-rechazada') {
      this.logger.warn({ evento: tipo, taller, ...datos });
      return;
    }
    const navegador = req.header('user-agent')?.slice(0, MAX_NAVEGADOR);
    this.logger.error({ evento: 'error-web', taller, ...datos, navegador });
  }
}
