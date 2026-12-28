import { Injectable } from '@nestjs/common';
import { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import type { TareaDiariaRepositorio } from '../../../shared/domain/tarea-diaria.js';

/** `tarea_diaria` es global: la tarea corre una vez al día para todos los talleres. */
@Injectable()
export class PrismaTareaDiaria implements TareaDiariaRepositorio {
  constructor(private readonly prisma: PrismaPlataforma) {}

  async reclamar(nombre: string, dia: string): Promise<boolean> {
    const { count } = await this.prisma.tareaDiaria.createMany({
      data: [{ nombre, dia }],
      skipDuplicates: true,
    });
    return count === 1;
  }
}
