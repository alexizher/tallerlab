import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import { type CuentasPlataforma, VIGENCIA_RECUERDO_SEGUNDOS } from '../domain/panel-plataforma.js';

@Injectable()
export class PrismaCuentasPlataforma implements CuentasPlataforma {
  constructor(private readonly prisma: PrismaPlataforma) {}

  buscar(email: string) {
    return this.prisma.usuario.findUnique({
      where: { email, activo: true, superadmin: true },
      select: { id: true, hashPassword: true },
    });
  }

  async abrirSesion(usuarioId: string, ahora: Date) {
    const id = randomUUID();
    const expiraEn = new Date(ahora.getTime() + VIGENCIA_RECUERDO_SEGUNDOS * 1000);
    await this.prisma.$transaction([
      this.prisma.sesionPlataforma.deleteMany({ where: { usuarioId, expiraEn: { lte: ahora } } }),
      this.prisma.sesionPlataforma.create({ data: { id, usuarioId, expiraEn } }),
    ]);
    return id;
  }

  deSesion(sesionId: string, usuarioId: string, ahora: Date) {
    return this.prisma.usuario.findFirst({
      where: {
        id: usuarioId,
        activo: true,
        superadmin: true,
        sesionesPlataforma: { some: { id: sesionId, expiraEn: { gt: ahora } } },
      },
      select: { id: true, hashPassword: true },
    });
  }

  async cerrarSesion(sesionId: string) {
    await this.prisma.sesionPlataforma.deleteMany({ where: { id: sesionId } });
  }

  async vigente(id: string) {
    return (await this.prisma.usuario.count({ where: { id, activo: true, superadmin: true } })) > 0;
  }
}
