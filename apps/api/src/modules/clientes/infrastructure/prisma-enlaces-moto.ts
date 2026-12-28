import { procedenciaDe } from '@tallerlab/contracts';
import { Inject, Injectable } from '@nestjs/common';
import type { VistaPublicaMoto } from '@tallerlab/contracts';
import { motoDelEnlace } from '../../../shared/infrastructure/taller/moto-del-enlace.js';
import { hashDeTokenEnlace } from '../../../shared/domain/enlace.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { EnlacesMoto } from '../domain/puertos.js';

/** Órdenes que muestra el enlace: las últimas, la más reciente primero. */
const ORDENES_VISIBLES = 10;

@Injectable()
export class PrismaEnlacesMoto implements EnlacesMoto {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  /** Guarda solo el hash: el token en claro lo conoce únicamente quien lo generó. */
  async guardarEnlace(motoId: string, token: string, venceEn: Date): Promise<void> {
    await this.prisma.moto.update({
      where: { id: motoId },
      data: { enlaceHash: hashDeTokenEnlace(token), enlaceVenceEn: venceEn },
    });
  }

  async vistaPorToken(token: string): Promise<VistaPublicaMoto | null> {
    // Un enlace vencido, revocado o de otro taller no existe para este subdominio.
    const moto = await this.prisma.moto.findFirst({
      where: motoDelEnlace(token),
      select: {
        placa: true,
        marca: true,
        modelo: true,
        anio: true,
        kmActual: true,
        ordenes: {
          where: { estado: { not: 'CANCELADA' } },
          orderBy: { creadaEn: 'desc' },
          take: ORDENES_VISIBLES,
          select: {
            numero: true,
            estado: true,
            creadaEn: true,
            actualizadaEn: true,
            total: true,
            lineas: {
              select: {
                descripcion: true,
                cantidad: true,
                precioUnitario: true,
                tipo: true,
                repuestoId: true,
                procedencia: true,
                marca: true,
              },
            },
            historial: { orderBy: { en: 'asc' }, select: { a: true, en: true } },
          },
        },
      },
    });
    if (!moto) return null;
    return {
      ...moto,
      ordenes: moto.ordenes.map((o) => ({
        numero: o.numero,
        estado: o.estado,
        creadaEn: o.creadaEn.toISOString(),
        actualizadaEn: o.actualizadaEn.toISOString(),
        total: Number(o.total),
        lineas: o.lineas.map((l) => ({
          descripcion: l.descripcion,
          procedencia: l.tipo === 'REPUESTO' ? procedenciaDe(l) : null,
          marca: l.marca,
          cantidad: Number(l.cantidad),
          precioUnitario: Number(l.precioUnitario),
        })),
        historial: o.historial.map((h) => ({ estado: h.a, en: h.en.toISOString() })),
      })),
    };
  }
}
