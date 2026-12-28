import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TALLER_SOLO_LECTURA } from '@tallerlab/contracts';
import {
  esSoloLectura,
  estadoEfectivo,
  PERIODOS_PAGADOS,
  type PeriodosPagados,
} from '../../domain/estado-taller.js';
import { RELOJ, type Reloj } from '../../domain/reloj.js';
import { PERMITIDO_EN_SOLO_LECTURA, type RequestAutenticado } from '../auth/decoradores.js';
import { PrismaPlataforma } from '../prisma/prisma-plataforma.service.js';

const METODOS_DE_LECTURA = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Guarda global: con el taller en SOLO_LECTURA toda escritura responde 403
 * TALLER_SOLO_LECTURA, salvo las rutas marcadas con @PermitidoEnSoloLectura().
 * Las peticiones sin taller (salud, webhook de WhatsApp) no pasan por aquí.
 */
@Injectable()
export class SoloLecturaGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaPlataforma,
    @Inject(PERIODOS_PAGADOS) private readonly periodos: PeriodosPagados,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const request = ctx.switchToHttp().getRequest<RequestAutenticado>();
    if (!request.tallerId || METODOS_DE_LECTURA.has(request.method)) return true;
    if (
      this.reflector.getAllAndOverride<boolean>(PERMITIDO_EN_SOLO_LECTURA, [
        ctx.getHandler(),
        ctx.getClass(),
      ])
    ) {
      return true;
    }

    const taller = await this.prisma.taller.findUniqueOrThrow({
      where: { id: request.tallerId },
      select: {
        estado: true,
        pruebaHasta: true,
        exentoCobro: true,
        gratisHasta: true,
        modoAcceso: true,
      },
    });
    const ahora = this.reloj.ahora();
    const periodoHasta = await this.periodos.vigenteHasta(request.tallerId, ahora);
    if (!esSoloLectura(estadoEfectivo(taller, periodoHasta, ahora))) return true;
    throw new ForbiddenException({
      statusCode: 403,
      code: TALLER_SOLO_LECTURA,
      message: 'Tu suscripción venció. Paga para volver a registrar cambios.',
    });
  }
}
