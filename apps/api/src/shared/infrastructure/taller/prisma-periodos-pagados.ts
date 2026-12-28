import { Injectable } from '@nestjs/common';
import type { PeriodosPagados } from '../../domain/estado-taller.js';
import { PrismaPlataforma } from '../prisma/prisma-plataforma.service.js';

@Injectable()
export class PrismaPeriodosPagados implements PeriodosPagados {
  constructor(private readonly prisma: PrismaPlataforma) {}

  async vigenteHasta(tallerId: string, ahora: Date): Promise<Date | null> {
    const periodo = await this.prisma.periodoPagado.findFirst({
      where: { tallerId, inicio: { lte: ahora }, fin: { gt: ahora } },
      orderBy: { fin: 'desc' },
      select: { fin: true },
    });
    return periodo?.fin ?? null;
  }
}
