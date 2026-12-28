import { Injectable } from '@nestjs/common';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import type { RegistroPendienteRepositorio } from '../domain/puertos.js';
import {
  MAX_INTENTOS_POR_CORREO,
  MAX_INTENTOS_REGISTRO,
  RegistroPendiente,
  VENTANA_ENVIOS_MS,
} from '../domain/registro-pendiente.js';

@Injectable()
export class PrismaRegistroPendienteRepositorio implements RegistroPendienteRepositorio {
  constructor(private readonly prisma: PrismaPlataforma) {}

  async guardar(registro: RegistroPendiente): Promise<void> {
    await this.prisma.registroPendiente.create({ data: registro.datos });
  }

  async buscarPorHashToken(hashToken: string): Promise<RegistroPendiente | null> {
    const fila = await this.prisma.registroPendiente.findUnique({ where: { hashToken } });
    return fila ? RegistroPendiente.desde(fila) : null;
  }

  async purgar(ahora: Date): Promise<void> {
    await this.prisma.registroPendiente.deleteMany({
      where: { creadoEn: { lt: desde(ahora) } },
    });
  }

  async enviosDelCorreo(
    email: string,
    ahora: Date,
  ): Promise<{ ultimoEnvio: Date | null; enLaVentana: number; vivos: number }> {
    const [enLaVentana, vivos, ultimo] = await Promise.all([
      this.prisma.registroPendiente.count({ where: { email, creadoEn: { gte: desde(ahora) } } }),
      this.prisma.registroPendiente.count({ where: { email, expiraEn: { gt: ahora } } }),
      this.prisma.registroPendiente.findFirst({
        where: { email },
        orderBy: { creadoEn: 'desc' },
        select: { creadoEn: true },
      }),
    ]);
    return { ultimoEnvio: ultimo?.creadoEn ?? null, enLaVentana, vivos };
  }

  enviosDeLaIp(ip: string, ahora: Date): Promise<number> {
    return this.prisma.registroPendiente.count({ where: { ip, creadoEn: { gte: desde(ahora) } } });
  }

  enviosEnLaVentana(ahora: Date): Promise<number> {
    return this.prisma.registroPendiente.count({ where: { creadoEn: { gte: desde(ahora) } } });
  }

  async reservarIntento(id: string, email: string, ahora: Date): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      // Un intento por correo a la vez: sin esto dos intentos simultáneos leen la misma suma.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${email}))`;
      const { _sum } = await tx.registroPendiente.aggregate({
        where: { email, creadoEn: { gte: desde(ahora) } },
        _sum: { intentos: true },
      });
      if ((_sum.intentos ?? 0) >= MAX_INTENTOS_POR_CORREO) return false;
      const { count } = await tx.registroPendiente.updateMany({
        where: { id, intentos: { lt: MAX_INTENTOS_REGISTRO } },
        data: { intentos: { increment: 1 } },
      });
      return count === 1;
    });
  }
}

const desde = (ahora: Date): Date => new Date(ahora.getTime() - VENTANA_ENVIOS_MS);
