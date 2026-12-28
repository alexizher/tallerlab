import {
  ForbiddenException,
  Injectable,
  type NestMiddleware,
  NotFoundException,
} from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { PrismaPlataforma } from '../prisma/prisma-plataforma.service.js';
import { ContextoTaller } from './contexto-taller.js';

export const CABECERA_TALLER = 'x-taller';

export type RequestConTaller = Request & { tallerId?: string };

/**
 * Lee el slug del subdominio (cabecera X-Taller que pone la web), lo resuelve a su id y
 * corre el resto de la petición dentro del contexto de ese taller.
 */
@Injectable()
export class ResolverTallerMiddleware implements NestMiddleware {
  constructor(private readonly prisma: PrismaPlataforma) {}

  async use(req: RequestConTaller, res: Response, next: NextFunction): Promise<void> {
    const slug = req.header(CABECERA_TALLER)?.trim().toLowerCase();
    const taller = slug
      ? await this.prisma.taller.findUnique({ where: { slug }, select: { id: true, estado: true } })
      : null;
    if (!taller) {
      throw new NotFoundException({
        statusCode: 404,
        code: 'TALLER_NO_EXISTE',
        message: 'Ese taller no existe.',
      });
    }
    if (taller.estado === 'SUSPENDIDO') {
      throw new ForbiddenException({
        statusCode: 403,
        code: 'TALLER_SUSPENDIDO',
        message: 'El acceso a este taller está suspendido.',
      });
    }
    req.tallerId = taller.id;
    await ContextoTaller.ejecutar(
      taller.id,
      () =>
        new Promise<void>((resolve) => {
          res.once('finish', resolve);
          res.once('close', resolve);
          next();
        }),
    );
  }
}
