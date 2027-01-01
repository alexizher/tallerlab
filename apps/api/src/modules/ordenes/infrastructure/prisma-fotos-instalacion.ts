import { Inject, Injectable } from '@nestjs/common';
import type { FotosInstalacion, MomentoFoto } from '@tallerlab/contracts';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';
import {
  ESTADOS_CON_FOTOS_FIJAS,
  type FotosInstalacionRepositorio,
  type NuevaFotoInstalacion,
} from '../domain/fotos-instalacion.js';

@Injectable()
export class PrismaFotosInstalacion implements FotosInstalacionRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async listar(ordenId: string): Promise<FotosInstalacion[]> {
    const lineas = await this.prisma.lineaOrden.findMany({
      where: { ordenId, tipo: 'REPUESTO' },
      select: {
        id: true,
        descripcion: true,
        fotosInstalacion: { select: { id: true, momento: true }, orderBy: { momento: 'asc' } },
      },
      orderBy: { id: 'asc' },
    });
    return lineas.map((l) => ({
      ordenId,
      lineaId: l.id,
      descripcion: l.descripcion,
      fotos: l.fotosInstalacion.map((f) => ({ momento: f.momento, version: f.id })),
    }));
  }

  async esRepuestoDeLaOrden(ordenId: string, lineaId: string): Promise<boolean> {
    const total = await this.prisma.lineaOrden.count({
      where: { id: lineaId, ordenId, tipo: 'REPUESTO' },
    });
    return total > 0;
  }

  async guardar({ ordenId, lineaId, momento, foto, autorId }: NuevaFotoInstalacion) {
    return this.prisma.$transaction(async (tx) => {
      const [orden] = await tx.$queryRaw<{ estado: string }[]>`
        SELECT estado::text FROM orden WHERE id = ${ordenId}::uuid FOR UPDATE`;
      if (!orden) return 'NO_EXISTE' as const;
      if (ESTADOS_CON_FOTOS_FIJAS.some((e) => e === orden.estado)) return 'ORDEN_CERRADA' as const;
      const linea = await tx.lineaOrden.findFirst({
        where: { id: lineaId, ordenId, tipo: 'REPUESTO' },
        select: { fotosInstalacion: { where: { momento }, select: { id: true, keyR2: true } } },
      });
      if (!linea) return 'NO_EXISTE' as const;
      const anterior = linea.fotosInstalacion[0];
      if (anterior) await tx.fotoInstalacion.delete({ where: { id: anterior.id } });
      const tallerId = ContextoTaller.actual();
      await tx.fotoInstalacion.create({
        data: {
          tallerId,
          lineaOrdenId: lineaId,
          momento,
          keyR2: foto.clave,
          mime: foto.contentType,
          bytes: foto.bytes,
          creadaPor: autorId,
        },
      });
      await tx.auditoria.create({
        data: {
          usuarioId: autorId,
          accion: anterior ? 'CAMBIAR_FOTO_INSTALACION' : 'SUBIR_FOTO_INSTALACION',
          entidad: 'linea_orden',
          entidadId: lineaId,
          datos: { tallerId, ordenId, momento, anterior: anterior?.keyR2 ?? null },
        },
      });
      return { anterior: anterior?.keyR2 ?? null };
    });
  }

  async clave(ordenId: string, lineaId: string, momento: MomentoFoto): Promise<string | null> {
    const foto = await this.prisma.fotoInstalacion.findFirst({
      where: { momento, lineaOrden: { id: lineaId, ordenId } },
      select: { keyR2: true },
    });
    return foto?.keyR2 ?? null;
  }
}
