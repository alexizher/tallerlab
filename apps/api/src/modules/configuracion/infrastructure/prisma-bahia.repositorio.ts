import { Inject, Injectable } from '@nestjs/common';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { BahiaRepositorio, BahiaVista } from '../domain/puertos.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

const CAMPOS = { id: true, nombre: true, activa: true } as const;

@Injectable()
export class PrismaBahiaRepositorio implements BahiaRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  listar(): Promise<BahiaVista[]> {
    return this.prisma.bahia.findMany({ select: CAMPOS, orderBy: { nombre: 'asc' } });
  }

  async existeNombre(nombre: string, exceptoId?: string): Promise<boolean> {
    const filtroId = exceptoId ? { id: { not: exceptoId } } : {};
    const total = await this.prisma.bahia.count({
      where: { nombre: { equals: nombre, mode: 'insensitive' }, ...filtroId },
    });
    return total > 0;
  }

  contarActivas(): Promise<number> {
    return this.prisma.bahia.count({ where: { activa: true } });
  }

  async crear(nombre: string): Promise<BahiaVista> {
    const tallerId = ContextoTaller.actual();
    return this.prisma.bahia.create({ data: { tallerId, nombre }, select: CAMPOS });
  }

  async actualizar(
    id: string,
    cambios: { nombre?: string | undefined; activa?: boolean | undefined },
  ): Promise<BahiaVista | null> {
    const { count } = await this.prisma.bahia.updateMany({
      where: { id },
      data: {
        ...(cambios.nombre !== undefined ? { nombre: cambios.nombre } : {}),
        ...(cambios.activa !== undefined ? { activa: cambios.activa } : {}),
      },
    });
    return count === 0 ? null : this.prisma.bahia.findUnique({ where: { id }, select: CAMPOS });
  }
}
