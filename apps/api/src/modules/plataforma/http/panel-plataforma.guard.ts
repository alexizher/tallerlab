import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import {
  CUENTAS_PLATAFORMA,
  SESIONES_PLATAFORMA,
  type CuentasPlataforma,
  type SesionesPlataforma,
} from '../domain/panel-plataforma.js';

export type PeticionPanelPlataforma = Request & { administradorPlataforma?: string };

@Injectable()
export class PanelPlataformaGuard implements CanActivate {
  constructor(
    @Inject(CUENTAS_PLATAFORMA) private readonly cuentas: CuentasPlataforma,
    @Inject(SESIONES_PLATAFORMA) private readonly sesiones: SesionesPlataforma,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest<PeticionPanelPlataforma>();
    const [esquema, token] = req.headers.authorization?.split(' ') ?? [];
    const id = esquema === 'Bearer' && token ? await this.sesiones.verificar(token) : null;
    if (!id || !(await this.cuentas.vigente(id))) {
      throw new UnauthorizedException('Inicia sesión en el panel de plataforma.');
    }
    req.administradorPlataforma = id;
    return true;
  }
}

/** Id de quien opera el panel; exige que la ruta use PanelPlataformaGuard. */
export const AdministradorPlataforma = createParamDecorator(
  (_datos: unknown, ctx: ExecutionContext): string => {
    const id = ctx.switchToHttp().getRequest<PeticionPanelPlataforma>().administradorPlataforma;
    if (!id) throw new UnauthorizedException('Inicia sesión en el panel de plataforma.');
    return id;
  },
);
