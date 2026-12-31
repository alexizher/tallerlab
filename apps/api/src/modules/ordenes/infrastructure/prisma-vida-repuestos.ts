import { Inject, Injectable } from '@nestjs/common';
import {
  type AjusteRegreso,
  type AjusteVidaRepuesto,
  type RegresoPendiente,
  type RegresoServicio,
  regresoServicio,
  unidadVida,
  type VidaRepuestoOrden,
  vidaRepuestoOrden,
} from '@tallerlab/contracts';
import { fechaColombia } from '../../../shared/domain/index.js';
import { diasVida } from '../../../shared/domain/vida-instalada.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type {
  CierreRegreso,
  ResultadoVida,
  VidaRepuestosRepositorio,
} from '../domain/vida-repuestos.js';
import { REGRESO_ABIERTO } from '../../../shared/infrastructure/regreso-abierto.js';
import { VersionDesactualizadaError } from '../domain/puertos.js';

const DIA_MS = 86_400_000;

const regresosAbiertos = (motoId: string) => ({
  ...REGRESO_ABIERTO,
  orden: { motoId, estado: 'ENTREGADA' as const, entregadaEn: { not: null } },
});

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
  guardar(ordenId: string, lineaId: string, { version, ...vida }: AjusteVidaRepuesto) {
    return this.ajustar({ id: lineaId, ordenId, tipo: 'REPUESTO' }, version, vida);
  }

  async listarRegresos(ordenId: string): Promise<RegresoServicio[]> {
    const filas = await this.prisma.lineaOrden.findMany({
      where: { ordenId, tipo: 'MANO_OBRA' },
      orderBy: { id: 'asc' },
    });
    return filas.map((l) =>
      regresoServicio.parse({ ...l, lineaId: l.id, sinCosto: l.regresoSinCosto }),
    );
  }

  guardarRegreso(
    ordenId: string,
    lineaId: string,
    { version, sinCosto, ...vida }: AjusteRegreso,
  ): Promise<ResultadoVida> {
    const datos = { ...vida, regresoSinCosto: sinCosto };
    return this.ajustar({ id: lineaId, ordenId, tipo: 'MANO_OBRA' }, version, datos);
  }

  async regresosDeMoto(motoId: string): Promise<RegresoPendiente[]> {
    const filas = await this.prisma.lineaOrden.findMany({
      where: regresosAbiertos(motoId),
      orderBy: { orden: { entregadaEn: 'asc' } },
      include: { orden: { select: { numero: true, kmIngreso: true, entregadaEn: true } } },
    });
    return filas.map((l) => {
      const entregadaEn = l.orden.entregadaEn!;
      const dias = diasVida(entregadaEn, l.vidaTiempo, unidadVida.parse(l.vidaUnidad));
      return {
        lineaId: l.id,
        descripcion: l.descripcion,
        ordenNumero: l.orden.numero,
        sinCosto: l.regresoSinCosto,
        km: l.vidaKm === null ? null : l.orden.kmIngreso + l.vidaKm,
        fecha:
          dias === null ? null : fechaColombia(new Date(entregadaEn.getTime() + dias * DIA_MS)),
      };
    });
  }

  async atiendeMoto(usuarioId: string, motoId: string): Promise<boolean> {
    const orden = await this.prisma.orden.findFirst({
      where: {
        motoId,
        mecanicoId: usuarioId,
        estado: { notIn: ['ENTREGADA', 'CANCELADA'] },
      },
      select: { id: true },
    });
    return orden !== null;
  }

  cerrarRegreso({ motoId, lineaId, usuarioId, en }: CierreRegreso): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.lineaOrden.updateMany({
        where: { id: lineaId, ...regresosAbiertos(motoId) },
        data: { regresoCerradoEn: en },
      });
      if (count !== 1) return false;
      await tx.auditoria.create({
        data: {
          usuarioId,
          accion: 'REGRESO_HECHO',
          entidad: 'linea_orden',
          entidadId: lineaId,
          datos: { motoId },
        },
      });
      return true;
    });
  }

  /** Cambia la línea solo si la orden sigue abierta y nadie la tocó entre tanto. */
  private async ajustar(
    linea: { id: string; ordenId: string; tipo: 'REPUESTO' | 'MANO_OBRA' },
    version: number,
    datos: Omit<AjusteVidaRepuesto, 'version'> & { regresoSinCosto?: boolean },
  ): Promise<ResultadoVida> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (!(await tx.lineaOrden.findFirst({ where: linea }))) return 'NO_EXISTE' as const;
        const cambio = await tx.orden.updateMany({
          where: {
            id: linea.ordenId,
            version,
            estado: { notIn: ['PAGADA', 'ENTREGADA', 'CANCELADA'] },
          },
          data: { version: { increment: 1 } },
        });
        if (cambio.count !== 1) throw new VersionDesactualizadaError();
        await tx.lineaOrden.update({
          where: { id: linea.id },
          data: { ...datos, vidaDefinida: true },
        });
        return 'OK' as const;
      });
    } catch (error) {
      if (error instanceof VersionDesactualizadaError) return 'VERSION_DESACTUALIZADA' as const;
      throw error;
    }
  }
}
