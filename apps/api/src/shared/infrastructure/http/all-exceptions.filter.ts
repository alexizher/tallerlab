import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { textoSinDatos } from '@tallerlab/contracts';
import type { Response } from 'express';
import type { DetalleDelRechazo } from './registro-peticiones.js';

/** Responde errores HTTP tal cual y oculta el detalle de cualquier otro error. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      response.locals.rechazo = detalleDe(body);
      response
        .status(status)
        .json(typeof body === 'string' ? { statusCode: status, message: body } : body);
      return;
    }

    const pila = exception instanceof Error ? exception.stack : undefined;
    this.logger.error({
      evento: 'error',
      peticion: response.locals.peticion,
      pila: textoSinDatos(pila ?? String(exception)),
    });
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Error interno del servidor',
    });
  }
}

/** El mensaje que vio la persona y los campos que fallaron, sin sus valores. */
function detalleDe(cuerpo: string | object): DetalleDelRechazo {
  if (typeof cuerpo === 'string') return { motivo: textoSinDatos(cuerpo) };
  const motivo = 'message' in cuerpo && typeof cuerpo.message === 'string' && cuerpo.message;
  const campos = 'campos' in cuerpo && Array.isArray(cuerpo.campos) && cuerpo.campos.map(String);
  return { ...(motivo && { motivo: textoSinDatos(motivo) }), ...(campos && { campos }) };
}
