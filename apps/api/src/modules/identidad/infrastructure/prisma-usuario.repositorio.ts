import { quitarTelegram } from '../../../shared/infrastructure/prisma/prisma-telegram.js';
import { Inject, Injectable } from '@nestjs/common';
import type { RolMembresia } from '@tallerlab/contracts';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type {
  PersonalDelTaller,
  UsuarioIdentidad,
  UsuarioRepositorio,
  VinculoTaller,
} from '../domain/puertos.js';

const CAMPOS = {
  id: true,
  email: true,
  nombre: true,
  hashPassword: true,
  activo: true,
  superadmin: true,
} as const;

@Injectable()
export class PrismaUsuarioRepositorio implements UsuarioRepositorio {
  /**
   * `prisma` toca las tablas de plataforma (usuario, membresía). La ficha de cliente es de
   * negocio y tiene RLS: va por `taller`, que fija el taller de la petición.
   */
  constructor(
    private readonly prisma: PrismaPlataforma,
    @Inject(PrismaTaller) private readonly taller: PrismaTaller,
  ) {}

  buscarPorEmail(email: string): Promise<UsuarioIdentidad | null> {
    return this.prisma.usuario.findUnique({ where: { email }, select: CAMPOS });
  }

  buscarPorId(id: string): Promise<UsuarioIdentidad | null> {
    return this.prisma.usuario.findUnique({ where: { id }, select: CAMPOS });
  }

  async vinculoEnTaller(usuarioId: string, tallerId: string): Promise<VinculoTaller | null> {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: {
        superadmin: true,
        membresias: { where: { tallerId }, select: { rol: true, activo: true } },
      },
    });
    if (!usuario) return null;
    const fichas = await this.taller.cliente.count({ where: { usuarioId, tallerId } });
    return {
      superadmin: usuario.superadmin,
      rolMembresia: usuario.membresias[0]?.rol ?? null,
      membresiaActiva: usuario.membresias[0]?.activo ?? false,
      esCliente: fichas > 0,
    };
  }

  async esPersonalEnAlgunTaller(usuarioId: string): Promise<boolean> {
    const usuario = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: { superadmin: true, _count: { select: { membresias: { where: { activo: true } } } } },
    });
    return !!usuario && (usuario.superadmin || usuario._count.membresias > 0);
  }

  async crearCliente(datos: {
    tallerId: string;
    email: string;
    nombre: string;
    aceptaTratamientoEn: Date;
  }): Promise<string> {
    const usuario = await this.taller.usuario.create({
      data: {
        email: datos.email,
        clientes: {
          create: {
            tallerId: datos.tallerId,
            nombre: datos.nombre,
            aceptaTratamientoDatosEn: datos.aceptaTratamientoEn,
          },
        },
      },
      select: { id: true },
    });
    return usuario.id;
  }

  async agregarCliente(datos: {
    usuarioId: string;
    tallerId: string;
    nombre: string;
    aceptaTratamientoEn: Date;
  }): Promise<void> {
    await this.taller.cliente.create({
      data: {
        usuarioId: datos.usuarioId,
        tallerId: datos.tallerId,
        nombre: datos.nombre,
        aceptaTratamientoDatosEn: datos.aceptaTratamientoEn,
      },
    });
  }

  async crearSuperadmin(datos: { email: string; hashPassword: string }): Promise<string> {
    const usuario = await this.prisma.usuario.create({
      data: { ...datos, superadmin: true },
      select: { id: true },
    });
    return usuario.id;
  }

  async marcarSuperadmin(id: string): Promise<void> {
    await this.prisma.usuario.update({ where: { id }, data: { superadmin: true } });
  }

  buscarSuperadmin(): Promise<UsuarioIdentidad | null> {
    return this.prisma.usuario.findFirst({
      where: { superadmin: true },
      select: CAMPOS,
      orderBy: { creadoEn: 'asc' },
    });
  }

  async cambiarRol(usuarioId: string, tallerId: string, rol: RolMembresia): Promise<void> {
    await this.prisma.membresia.update({
      where: { usuarioId_tallerId: { usuarioId, tallerId } },
      data: { rol },
    });
  }

  async cambiarEmail(id: string, email: string): Promise<void> {
    await this.prisma.usuario.update({ where: { id }, data: { email } });
  }

  async invitarPersonal(datos: {
    tallerId: string;
    email: string;
    nombre: string;
    rol: RolMembresia;
  }): Promise<string> {
    const usuario = await this.prisma.usuario.create({
      data: {
        email: datos.email,
        nombre: datos.nombre,
        membresias: { create: { tallerId: datos.tallerId, rol: datos.rol } },
      },
      select: { id: true },
    });
    return usuario.id;
  }

  async listarPersonal(tallerId: string): Promise<PersonalDelTaller[]> {
    const filas = await this.prisma.membresia.findMany({
      where: { tallerId, usuario: { superadmin: false } },
      select: { rol: true, activo: true, usuario: { select: CAMPOS } },
      orderBy: [
        { activo: 'desc' },
        { usuario: { activo: 'desc' } },
        { usuario: { nombre: 'asc' } },
        { usuario: { email: 'asc' } },
      ],
    });
    return filas.map((f) => ({ ...f.usuario, rol: f.rol, activo: f.activo && f.usuario.activo }));
  }

  contarPersonalActivo(tallerId: string): Promise<number> {
    return this.prisma.membresia.count({
      where: { tallerId, activo: true, usuario: { activo: true, superadmin: false } },
    });
  }

  async cambiarActivo(
    id: string,
    tallerId: string,
    activo: boolean,
    ahora: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.membresia.updateMany({
        where: { usuarioId: id, tallerId, rol: { not: 'ADMIN' }, usuario: { superadmin: false } },
        data: { activo },
      });
      if (count === 0) return false;
      if (!activo) {
        await tx.refreshToken.updateMany({
          where: { usuarioId: id, tallerId, revocadoEn: null },
          data: { revocadoEn: ahora },
        });
      }
      return true;
    });
  }

  /** Quita también el Telegram vinculado: pudo ponerlo quien tenía la contraseña anterior. */
  async definirClave(id: string, hashPassword: string): Promise<void> {
    await this.prisma.usuario.update({
      where: { id },
      data: { hashPassword, ...quitarTelegram() },
    });
  }
}
