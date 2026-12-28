import { Injectable } from '@nestjs/common';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import { CodigoOtp } from '../domain/codigo-otp.js';
import type { CodigoOtpRepositorio } from '../domain/puertos.js';

@Injectable()
export class PrismaCodigoOtpRepositorio implements CodigoOtpRepositorio {
  constructor(private readonly prisma: PrismaPlataforma) {}

  async reemplazar(datos: {
    usuarioId: string;
    hash: string;
    enlaceHash?: string;
    expiraEn: Date;
  }): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.codigoOtp.updateMany({
        where: { usuarioId: datos.usuarioId, usadoEn: null },
        data: { usadoEn: new Date() },
      }),
      this.prisma.codigoOtp.create({ data: datos }),
    ]);
  }

  async ultimoVigente(usuarioId: string): Promise<CodigoOtp | null> {
    const fila = await this.prisma.codigoOtp.findFirst({
      where: { usuarioId, usadoEn: null },
      orderBy: { creadoEn: 'desc' },
    });
    return fila && CodigoOtp.desde(fila);
  }

  async porEnlaceHash(enlaceHash: string): Promise<CodigoOtp | null> {
    const fila = await this.prisma.codigoOtp.findUnique({ where: { enlaceHash } });
    return fila && CodigoOtp.desde(fila);
  }

  async guardar(codigo: CodigoOtp, intentosAntes: number): Promise<boolean> {
    const { id, intentos, usadoEn } = codigo.datos;
    const { count } = await this.prisma.codigoOtp.updateMany({
      where: { id, intentos: intentosAntes, usadoEn: null },
      data: { intentos, usadoEn },
    });
    return count === 1;
  }
}
