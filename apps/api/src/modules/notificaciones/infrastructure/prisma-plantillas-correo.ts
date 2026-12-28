import { Inject, Injectable } from '@nestjs/common';
import type { ClavePlantillaCorreo, TextoPlantillaCorreo } from '@tallerlab/contracts';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';
import type { PlantillasRepositorio } from '../domain/plantillas-repositorio.js';

const CONTENIDO = { asunto: true, cuerpo: true } as const;

@Injectable()
export class PrismaPlantillasCorreo implements PlantillasRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async listar() {
    const filas = await this.prisma.plantillaCorreo.findMany({
      select: { clave: true, ...CONTENIDO },
    });
    return new Map(filas.map(({ clave, ...contenido }) => [clave, contenido]));
  }

  buscar(clave: ClavePlantillaCorreo) {
    return this.prisma.plantillaCorreo.findUnique({
      where: { tallerId_clave: { tallerId: ContextoTaller.actual(), clave } },
      select: CONTENIDO,
    });
  }

  async guardar(clave: ClavePlantillaCorreo, contenido: TextoPlantillaCorreo) {
    const tallerId = ContextoTaller.actual();
    await this.prisma.plantillaCorreo.upsert({
      where: { tallerId_clave: { tallerId, clave } },
      create: { tallerId, clave, ...contenido },
      update: contenido,
    });
  }

  async borrar(clave: ClavePlantillaCorreo) {
    await this.prisma.plantillaCorreo.deleteMany({
      where: { tallerId: ContextoTaller.actual(), clave },
    });
  }
}
