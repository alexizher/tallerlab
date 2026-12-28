import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import { encolarTelegramCobros } from './encolar-telegram-cobros.js';
import { Inject, Injectable } from '@nestjs/common';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import type {
  AvisosSuscripcionRepositorio,
  TallerParaAviso,
  TipoAvisoSuscripcion,
} from '../domain/avisos-suscripcion.js';

/** `aviso_suscripcion` es de plataforma: se usa con el rol dueño, igual que el resto de cobros. */
@Injectable()
export class PrismaAvisosSuscripcion implements AvisosSuscripcionRepositorio {
  constructor(
    private readonly prisma: PrismaPlataforma,
    @Inject(ENV) private readonly env: Env,
  ) {}

  async taller(tallerId: string): Promise<TallerParaAviso | null> {
    const fila = await this.prisma.taller.findUnique({
      where: { id: tallerId },
      select: {
        slug: true,
        nombre: true,
        estado: true,
        pruebaHasta: true,
        exentoCobro: true,
        gratisHasta: true,
        membresias: {
          where: { rol: 'ADMIN', activo: true, usuario: { activo: true, email: { not: null } } },
          orderBy: { usuario: { creadoEn: 'asc' } },
          take: 1,
          select: { usuario: { select: { email: true } } },
        },
      },
    });
    if (!fila) return null;
    const { membresias, ...datos } = fila;
    return { ...datos, correoAdmin: membresias[0]?.usuario.email ?? null };
  }

  async hayPeriodoPagadoDespuesDe(tallerId: string, fecha: Date): Promise<boolean> {
    const periodo = await this.prisma.periodoPagado.findFirst({
      where: { tallerId, fin: { gt: fecha } },
      select: { tallerId: true },
    });
    return periodo !== null;
  }

  async marcar(tallerId: string, tipo: TipoAvisoSuscripcion): Promise<boolean> {
    const { count } = await this.prisma.avisoSuscripcion.createMany({
      data: [{ tallerId, tipo }],
      skipDuplicates: true,
    });
    return count === 1;
  }

  async encolarTelegram(
    tallerId: string,
    tipo: TipoAvisoSuscripcion,
    aviso: { asunto: string; texto: string },
  ): Promise<boolean> {
    if (!this.env.TELEGRAM_BOT_TOKEN) return false;
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.avisoSuscripcion.createMany({
        data: [{ tallerId, tipo: `TELEGRAM:${tipo}` }],
        skipDuplicates: true,
      });
      if (count !== 1) return false;
      await encolarTelegramCobros(tx, tallerId, tallerId, aviso);
      return true;
    });
  }

  async desmarcar(tallerId: string, tipo: TipoAvisoSuscripcion): Promise<void> {
    await this.prisma.avisoSuscripcion.deleteMany({ where: { tallerId, tipo } });
  }
}
