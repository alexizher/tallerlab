import { Injectable } from '@nestjs/common';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import type { DatosEnlaceClave } from '../domain/enlace-clave.js';
import type { EnlaceClaveRepositorio } from '../domain/puertos.js';

@Injectable()
export class PrismaEnlaceClaveRepositorio implements EnlaceClaveRepositorio {
  constructor(private readonly prisma: PrismaPlataforma) {}

  async reemplazar(datos: { usuarioId: string; hash: string; expiraEn: Date }): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.enlaceClave.deleteMany({ where: { usuarioId: datos.usuarioId, usadoEn: null } }),
      this.prisma.enlaceClave.create({ data: datos }),
    ]);
  }

  buscarPorHash(hash: string): Promise<DatosEnlaceClave | null> {
    return this.prisma.enlaceClave.findUnique({
      where: { hash },
      select: { id: true, usuarioId: true, expiraEn: true, usadoEn: true },
    });
  }

  async marcarUsado(id: string, ahora: Date): Promise<boolean> {
    const { count } = await this.prisma.enlaceClave.updateMany({
      where: { id, usadoEn: null },
      data: { usadoEn: ahora },
    });
    return count === 1;
  }

  async anularPendientes(usuarioId: string): Promise<void> {
    await this.prisma.enlaceClave.deleteMany({ where: { usuarioId, usadoEn: null } });
  }
}
