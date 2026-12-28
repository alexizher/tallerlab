import { Inject, Injectable } from '@nestjs/common';
import type { FallaConocida } from '@tallerlab/contracts';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { ModeloMoto } from '../domain/falla-conocida.js';
import type { FallasConocidasRepositorio } from '../domain/puertos.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

const MAX_FALLAS = 20;

@Injectable()
export class PrismaFallasConocidas implements FallasConocidasRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async modeloDeOrden(ordenId: string): Promise<ModeloMoto | null> {
    const fila = await this.prisma.orden.findUnique({
      where: { id: ordenId },
      select: { moto: { select: { marca: true, modelo: true } } },
    });
    return fila?.moto ?? null;
  }

  modeloDeMoto(motoId: string): Promise<ModeloMoto | null> {
    return this.prisma.moto.findUnique({
      where: { id: motoId },
      select: { marca: true, modelo: true },
    });
  }

  async registrar(
    modelo: ModeloMoto,
    falla: { descripcion: string; solucion: string | null; ordenId: string },
  ): Promise<void> {
    const tallerId = ContextoTaller.actual();
    await this.prisma.fallaConocida.upsert({
      where: {
        tallerId_marca_modelo_descripcion: { tallerId, ...modelo, descripcion: falla.descripcion },
      },
      create: { tallerId, ...modelo, ...falla },
      update: {
        veces: { increment: 1 },
        ordenId: falla.ordenId,
        vistaEn: new Date(),
        ...(falla.solucion ? { solucion: falla.solucion } : {}),
      },
    });
  }

  async delModelo(modelo: ModeloMoto): Promise<FallaConocida[]> {
    const filas = await this.prisma.fallaConocida.findMany({
      where: modelo,
      orderBy: [{ veces: 'desc' }, { vistaEn: 'desc' }],
      take: MAX_FALLAS,
    });
    return filas.map((f) => ({
      id: f.id,
      descripcion: f.descripcion,
      solucion: f.solucion,
      veces: f.veces,
      vistaEn: f.vistaEn.toISOString(),
    }));
  }
}
