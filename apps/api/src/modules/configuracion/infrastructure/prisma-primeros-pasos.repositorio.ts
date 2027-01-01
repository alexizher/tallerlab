import { Inject, Injectable } from '@nestjs/common';
import { type PasoTaller, pasoTaller } from '@tallerlab/contracts';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';
import type { AvanceTaller, PrimerosPasosRepositorio } from '../domain/puertos.js';
import { NOMBRE_INICIAL } from './prisma-configuracion.repositorio.js';

@Injectable()
export class PrismaPrimerosPasosRepositorio implements PrimerosPasosRepositorio {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async avance(): Promise<AvanceTaller> {
    const tallerId = ContextoTaller.actual();
    const [ordenes, enlaces, paquetesActivos, personas, fila, ultima] = await Promise.all([
      this.prisma.orden.count({ where: { tallerId } }),
      this.prisma.moto.count({ where: { tallerId, enlaceHash: { not: null } } }),
      this.prisma.paqueteServicio.count({ where: { tallerId, activo: true } }),
      this.prisma.membresia.count({ where: { tallerId, activo: true } }),
      this.prisma.configuracionTaller.findUnique({
        where: { tallerId },
        select: { pasosOmitidos: true },
      }),
      this.prisma.orden.findFirst({
        where: { tallerId },
        orderBy: { numero: 'desc' },
        select: { moto: { select: { id: true, placa: true, clienteId: true } } },
      }),
    ]);
    return {
      ordenes,
      enlaces,
      paquetesActivos,
      personas,
      omitidos: conocidos(fila?.pasosOmitidos ?? []),
      vehiculo: ultima && {
        motoId: ultima.moto.id,
        placa: ultima.moto.placa,
        clienteId: ultima.moto.clienteId,
      },
    };
  }

  async omitir(pasos: readonly PasoTaller[]): Promise<void> {
    const tallerId = ContextoTaller.actual();
    await this.prisma.$transaction(async (tx) => {
      const fila = await tx.configuracionTaller.findUnique({
        where: { tallerId },
        select: { pasosOmitidos: true },
      });
      const pasosOmitidos = [...new Set([...(fila?.pasosOmitidos ?? []), ...pasos])];
      await tx.configuracionTaller.upsert({
        where: { tallerId },
        create: { tallerId, nombre: NOMBRE_INICIAL, pasosOmitidos },
        update: { pasosOmitidos },
      });
    });
  }
}

const conocidos = (guardados: readonly string[]): PasoTaller[] =>
  pasoTaller.options.filter((p) => guardados.includes(p));
