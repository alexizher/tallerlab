import { Injectable } from '@nestjs/common';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import type { CuentasPlataforma } from '../domain/panel-plataforma.js';

@Injectable()
export class PrismaCuentasPlataforma implements CuentasPlataforma {
  constructor(private readonly prisma: PrismaPlataforma) {}

  buscar(email: string) {
    return this.prisma.usuario.findUnique({
      where: { email, activo: true, superadmin: true },
      select: { id: true, hashPassword: true },
    });
  }

  async vigente(id: string) {
    return (await this.prisma.usuario.count({ where: { id, activo: true, superadmin: true } })) > 0;
  }
}
