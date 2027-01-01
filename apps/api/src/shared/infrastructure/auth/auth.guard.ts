import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Rol } from '@tallerlab/contracts';
import { PrismaTaller } from '../prisma/prisma-taller.service.js';
import { ES_PUBLICO, type RequestAutenticado, ROLES_PERMITIDOS } from './decoradores.js';
import { TokenAcceso } from './token-acceso.js';

/**
 * Guarda global: toda ruta exige token de acceso salvo las marcadas con
 * @Publico(), y el taller del token debe ser el del subdominio. Si la ruta tiene @Roles(), el rol del token debe estar en la lista.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: TokenAcceso,
    @Inject(PrismaTaller) private readonly prisma: PrismaTaller,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const objetivos = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(ES_PUBLICO, objetivos)) return true;

    const request = ctx.switchToHttp().getRequest<RequestAutenticado>();
    const [tipo, token] = request.headers.authorization?.split(' ') ?? [];
    const usuario = tipo === 'Bearer' && token ? await this.tokens.verificar(token) : null;
    // El token vale solo en el subdominio del taller con el que se emitió.
    if (!usuario || usuario.tallerId !== request.tallerId) {
      throw new UnauthorizedException('Inicia sesión para continuar');
    }
    if (usuario.rol !== 'CLIENTE' && usuario.rol !== 'SUPERADMIN') {
      const membresia = await this.prisma.membresia.count({
        where: {
          usuarioId: usuario.id,
          tallerId: usuario.tallerId,
          activo: true,
          rol: usuario.rol,
          usuario: { activo: true },
        },
      });
      if (!membresia) throw new UnauthorizedException('Inicia sesión para continuar');
    }
    // Quitarle el acceso a alguien del panel vale de inmediato también dentro de los talleres.
    if (usuario.rol === 'SUPERADMIN') {
      const vigente = await this.prisma.usuario.count({
        where: { id: usuario.id, activo: true, superadmin: true },
      });
      if (!vigente) throw new UnauthorizedException('Inicia sesión para continuar');
    }
    request.usuario = usuario;

    const roles = this.reflector.getAllAndOverride<Rol[] | undefined>(ROLES_PERMITIDOS, objetivos);
    // El SUPERADMIN da soporte: entra donde entra el admin del taller.
    const rolEfectivo = usuario.rol === 'SUPERADMIN' ? 'ADMIN' : usuario.rol;
    if (roles && !roles.includes(usuario.rol) && !roles.includes(rolEfectivo)) {
      throw new ForbiddenException('No tienes permiso para esta acción');
    }
    return true;
  }
}
