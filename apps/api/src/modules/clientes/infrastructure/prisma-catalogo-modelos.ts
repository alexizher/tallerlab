import { Inject, Injectable } from '@nestjs/common';
import { type ModeloSugerido, tipoDeVehiculo } from '@tallerlab/contracts';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { CatalogoModelos } from '../domain/puertos.js';

const CAMPOS = { marca: true, modelo: true, motor: true, cilindraje: true } as const;

@Injectable()
export class PrismaCatalogoModelos implements CatalogoModelos {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  conocidos(): Promise<ModeloSugerido[]> {
    return this.prisma.modeloMoto.findMany({
      select: { ...CAMPOS, tipo: true, otrosCilindrajes: true, frecuencia: true },
    });
  }

  async registrados(): Promise<ModeloSugerido[]> {
    const filas = await this.prisma.moto.findMany({
      distinct: ['marca', 'modelo'],
      select: { ...CAMPOS, placa: true },
      orderBy: [{ marca: 'asc' }, { modelo: 'asc' }],
    });
    return filas.flatMap(({ placa, ...modelo }) => {
      const tipo = tipoDeVehiculo(placa);
      return tipo ? [{ tipo, ...modelo, otrosCilindrajes: [], frecuencia: 0 }] : [];
    });
  }
}
