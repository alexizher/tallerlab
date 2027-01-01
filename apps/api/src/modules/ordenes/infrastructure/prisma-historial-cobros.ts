import { Inject, Injectable } from '@nestjs/common';
import type { ConsultaHistorialCobros } from '@tallerlab/contracts';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { textoLiteral } from '../../../shared/infrastructure/prisma/texto-literal.js';
import type { ModeloMoto } from '../domain/falla-conocida.js';
import type { HistorialCobrosRepositorio, LineaCobrada } from '../domain/historial-cobros.js';

const MAX_LINEAS = 50;

@Injectable()
export class PrismaHistorialCobros implements HistorialCobrosRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  modeloDeMoto(motoId: string): Promise<ModeloMoto | null> {
    return this.prisma.moto.findUnique({
      where: { id: motoId },
      select: { marca: true, modelo: true },
    });
  }

  async lineasCobradas({
    tipo,
    descripcion,
  }: Pick<ConsultaHistorialCobros, 'tipo' | 'descripcion'>): Promise<LineaCobrada[]> {
    const filas = await this.prisma.lineaOrden.findMany({
      where: {
        tipo,
        descripcion: { equals: textoLiteral(descripcion), mode: 'insensitive' },
        orden: { estado: { not: 'CANCELADA' } },
      },
      orderBy: { orden: { creadaEn: 'desc' } },
      take: MAX_LINEAS,
      select: {
        descripcion: true,
        marca: true,
        precioUnitario: true,
        repuesto: { select: { marca: true } },
        orden: {
          select: { creadaEn: true, moto: { select: { marca: true, modelo: true } } },
        },
      },
    });
    return filas.map((f) => ({
      descripcion: f.descripcion,
      marca: f.marca ?? f.repuesto?.marca ?? null,
      precioUnitario: Number(f.precioUnitario),
      fecha: f.orden.creadaEn,
      moto: f.orden.moto,
    }));
  }
}
