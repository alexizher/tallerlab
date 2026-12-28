import { Inject, Injectable } from '@nestjs/common';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { NombreTaller } from '../domain/puertos.js';

/** Igual que `NOMBRE_INICIAL` de configuración: lo que se ve mientras nadie lo cambie. */
const NOMBRE_INICIAL = 'Mi taller';

@Injectable()
export class PrismaNombreTaller implements NombreTaller {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async nombreTaller(): Promise<string> {
    const fila = await this.prisma.configuracionTaller.findFirst({ select: { nombre: true } });
    return fila?.nombre ?? NOMBRE_INICIAL;
  }
}
