import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Rol } from '@tallerlab/contracts';
import type { Request } from 'express';
import type { UsuarioAutenticado } from '../../domain/index.js';

export const ES_PUBLICO = 'esPublico';
export const PERMITIDO_EN_SOLO_LECTURA = 'permitidoEnSoloLectura';
export const ROLES_PERMITIDOS = 'rolesPermitidos';

/** La ruta no exige token de acceso. */
export const Publico = () => SetMetadata(ES_PUBLICO, true);

/**
 * Con el taller en SOLO_LECTURA la ruta sigue aceptando escrituras: cobro, sesión, enlace
 * público de la moto y cierre o entrega de órdenes ya abiertas.
 */
export const PermitidoEnSoloLectura = () => SetMetadata(PERMITIDO_EN_SOLO_LECTURA, true);

/** Solo estos roles pueden usar la ruta. */
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES_PERMITIDOS, roles);

export type RequestAutenticado = Request & { usuario?: UsuarioAutenticado; tallerId?: string };

/** Id del taller del subdominio de la petición. */
export const TallerActual = createParamDecorator(
  (_dato: unknown, ctx: ExecutionContext): string => {
    const tallerId = ctx.switchToHttp().getRequest<RequestAutenticado>().tallerId;
    if (!tallerId) throw new Error('TallerActual usado en una ruta sin taller');
    return tallerId;
  },
);

export const UsuarioActual = createParamDecorator(
  (_dato: unknown, ctx: ExecutionContext): UsuarioAutenticado => {
    const usuario = ctx.switchToHttp().getRequest<RequestAutenticado>().usuario;
    if (!usuario) throw new Error('UsuarioActual usado en una ruta pública');
    return usuario;
  },
);
