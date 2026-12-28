import { Inject, Injectable } from '@nestjs/common';
import type { AjusteVidaRepuesto, VidaRepuestoOrden } from '@tallerlab/contracts';
import { vidaRepuestoOrden } from '@tallerlab/contracts';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { VidaRepuestosRepositorio } from '../domain/vida-repuestos.js';
import { VersionDesactualizadaError } from '../domain/puertos.js';

@Injectable()
export class PrismaVidaRepuestos implements VidaRepuestosRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}
  async listar(ordenId: string): Promise<VidaRepuestoOrden[]> {
    const filas = await this.prisma.lineaOrden.findMany({
      where: { ordenId, tipo: 'REPUESTO' },
      include: { repuesto: true },
      orderBy: { id: 'asc' },
    });
    return filas.map((l) =>
      vidaRepuestoOrden.parse({
        lineaId: l.id,
        descripcion: l.descripcion,
        vidaKm: l.vidaDefinida ? l.vidaKm : (l.repuesto?.vidaKm ?? null),
        vidaTiempo: l.vidaDefinida ? l.vidaTiempo : (l.repuesto?.vidaDias ?? null),
        vidaUnidad: l.vidaDefinida ? l.vidaUnidad : 'DIAS',
      }),
    );
  }
  async guardar(ordenId: string, lineaId: string, datos: AjusteVidaRepuesto) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const linea = await tx.lineaOrden.findFirst({
          where: { id: lineaId, ordenId, tipo: 'REPUESTO' },
        });
        if (!linea) return 'NO_EXISTE' as const;
        const cambio = await tx.orden.updateMany({
          where: {
            id: ordenId,
            version: datos.version,
            estado: { notIn: ['PAGADA', 'ENTREGADA', 'CANCELADA'] },
          },
          data: { version: { increment: 1 } },
        });
        if (cambio.count !== 1) throw new VersionDesactualizadaError();
        const { version: _, ...vida } = datos;
        await tx.lineaOrden.update({
          where: { id: lineaId },
          data: { ...vida, vidaDefinida: true },
        });
        return 'OK' as const;
      });
    } catch (error) {
      if (error instanceof VersionDesactualizadaError) return 'VERSION_DESACTUALIZADA' as const;
      throw error;
    }
  }
}
