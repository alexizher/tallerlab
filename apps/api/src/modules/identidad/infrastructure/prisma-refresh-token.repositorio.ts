import { Injectable } from '@nestjs/common';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import type { RefreshTokenRepositorio } from '../domain/puertos.js';
import type { DatosRefreshToken } from '../domain/refresh-token.js';

@Injectable()
export class PrismaRefreshTokenRepositorio implements RefreshTokenRepositorio {
  constructor(private readonly prisma: PrismaPlataforma) {}

  async crear(datos: {
    usuarioId: string;
    tallerId: string;
    familia: string;
    hash: string;
    expiraEn: Date;
  }): Promise<void> {
    await this.prisma.refreshToken.createMany({ data: [datos], skipDuplicates: true });
  }

  buscarPorHash(hash: string): Promise<DatosRefreshToken | null> {
    return this.prisma.refreshToken.findUnique({
      where: { hash },
      select: {
        id: true,
        usuarioId: true,
        tallerId: true,
        familia: true,
        expiraEn: true,
        usadoEn: true,
        revocadoEn: true,
      },
    });
  }

  async marcarUsado(id: string, ahora: Date): Promise<boolean> {
    const { count } = await this.prisma.refreshToken.updateMany({
      where: { id, usadoEn: null, revocadoEn: null },
      data: { usadoEn: ahora },
    });
    return count === 1;
  }

  async revocarFamilia(familia: string, ahora: Date): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familia, revocadoEn: null },
      data: { revocadoEn: ahora },
    });
  }

  async revocarDelUsuario(usuarioId: string, ahora: Date, tallerId?: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { usuarioId, ...(tallerId ? { tallerId } : {}), revocadoEn: null },
      data: { revocadoEn: ahora },
    });
  }
}
