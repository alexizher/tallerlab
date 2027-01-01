import { Inject, Injectable } from '@nestjs/common';
import type { NuevoUsuarioPanel, UsuarioPanel } from '@tallerlab/contracts';
import { Result } from '../../../shared/domain/result.js';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import { PREFIJO_PLATAFORMA } from '../domain/intervenciones.js';
import type { ErrorAccesoPanel, UsuariosPanelPlataforma } from '../domain/usuarios-panel.js';

@Injectable()
export class PrismaUsuariosPanel implements UsuariosPanelPlataforma {
  constructor(
    private readonly prisma: PrismaPlataforma,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async listar(operador: string): Promise<UsuarioPanel[]> {
    const usuarios = await this.prisma.usuario.findMany({
      where: { superadmin: true },
      select: { id: true, nombre: true, email: true, activo: true, hashPassword: true },
      orderBy: { creadoEn: 'asc' },
    });
    return usuarios.map(({ hashPassword, ...usuario }) => ({
      ...usuario,
      claveDefinida: hashPassword !== null,
      esPropia: usuario.id === operador,
      esPrincipal: this.esPrincipal(usuario.email),
    }));
  }

  /**
   * Solo correos sin cuenta: convertir la de un cliente o un mecánico le daría acceso a todos
   * los talleres con una contraseña que ya usa en otra parte.
   */
  crear({ nombre, email }: NuevoUsuarioPanel, operador: string) {
    return this.prisma.$transaction(async (tx) => {
      const [creado] = await tx.usuario.createManyAndReturn({
        data: [{ nombre, email, superadmin: true }],
        skipDuplicates: true,
        select: { id: true },
      });
      if (!creado) return Result.fail('EMAIL_EN_USO' as const);
      await tx.auditoria.create({
        data: {
          usuarioId: operador,
          accion: `${PREFIJO_PLATAFORMA}CREAR_USUARIO_PANEL`,
          entidad: 'usuario',
          entidadId: creado.id,
        },
      });
      return Result.ok(creado.id);
    });
  }

  async cambiarActivo(
    id: string,
    activo: boolean,
    operador: string,
    ahora: Date,
  ): Promise<Result<void, ErrorAccesoPanel>> {
    if (id === operador) return Result.fail('ES_USTED');
    return this.prisma.$transaction(async (tx) => {
      const usuario = await tx.usuario.findUnique({
        where: { id, superadmin: true },
        select: { email: true },
      });
      if (!usuario) return Result.fail('NO_EXISTE');
      if (!activo && this.esPrincipal(usuario.email)) return Result.fail('ES_PRINCIPAL');
      const { count } = await tx.usuario.updateMany({
        where: { id, superadmin: true, activo: !activo },
        data: { activo },
      });
      if (count === 0) return Result.ok(undefined);
      if (!activo) {
        await tx.refreshToken.updateMany({
          where: { usuarioId: id, revocadoEn: null },
          data: { revocadoEn: ahora },
        });
        await tx.sesionPlataforma.deleteMany({ where: { usuarioId: id } });
        await tx.enlaceClave.deleteMany({ where: { usuarioId: id, usadoEn: null } });
      }
      await tx.auditoria.create({
        data: {
          usuarioId: operador,
          accion: `${PREFIJO_PLATAFORMA}CAMBIAR_USUARIO_PANEL`,
          entidad: 'usuario',
          entidadId: id,
          datos: { antes: { acceso: !activo }, despues: { acceso: activo } },
        },
      });
      return Result.ok(undefined);
    });
  }

  private esPrincipal(email: string | null): boolean {
    return email !== null && email === this.env.ADMIN_EMAIL?.trim().toLowerCase();
  }
}
