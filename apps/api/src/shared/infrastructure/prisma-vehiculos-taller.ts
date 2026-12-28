import { Inject, Injectable } from '@nestjs/common';
import type { VehiculosAtendidos } from '@tallerlab/contracts';
import type { VehiculosTaller } from '../domain/vehiculos-taller.js';
import { PrismaTaller } from './prisma/prisma-taller.service.js';
import { ContextoTaller } from './taller/contexto-taller.js';

@Injectable()
export class PrismaVehiculosTaller implements VehiculosTaller {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async atendidos(): Promise<VehiculosAtendidos> {
    const fila = await this.prisma.configuracionTaller.findUnique({
      where: { tallerId: ContextoTaller.actual() },
      select: { vehiculos: true },
    });
    return fila?.vehiculos ?? 'MOTOS';
  }
}
