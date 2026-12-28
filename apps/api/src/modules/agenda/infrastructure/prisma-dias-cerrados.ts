import { Inject, Injectable } from '@nestjs/common';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { DiasCerradosRepositorio } from '../domain/puertos.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

@Injectable()
export class PrismaDiasCerrados implements DiasCerradosRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async cerrar(fecha: string, motivo: string): Promise<void> {
    const dia = new Date(fecha);
    const tallerId = ContextoTaller.actual();
    await this.prisma.diaCerrado.upsert({
      where: { tallerId_fecha: { tallerId, fecha: dia } },
      create: { tallerId, fecha: dia, motivo },
      update: { motivo },
    });
  }

  async abrir(fecha: string): Promise<void> {
    await this.prisma.diaCerrado.deleteMany({ where: { fecha: new Date(fecha) } });
  }
}
