import { Inject, Injectable } from '@nestjs/common';
import { tokenEnlaceValido } from '../../../shared/domain/index.js';
import { motoDelEnlace } from '../../../shared/infrastructure/taller/moto-del-enlace.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import type { EnlacesDeOrdenes, MotoDelEnlace, OrdenDelEnlace } from '../domain/puertos.js';

@Injectable()
export class PrismaEnlacesDeOrdenes implements EnlacesDeOrdenes {
  constructor(@Inject(PrismaTaller) private readonly prisma: PrismaTaller) {}

  async motoPorToken(token: string): Promise<MotoDelEnlace | null> {
    // Un token con otro formato no existe: no hace falta preguntarle a la base.
    if (!tokenEnlaceValido(token)) return null;
    // Un enlace vencido, revocado o de otro taller no existe para este subdominio.
    const moto = await this.prisma.moto.findFirst({
      where: motoDelEnlace(token),
      select: {
        tallerId: true,
        cliente: { select: { usuarioId: true } },
        ordenes: {
          where: { estado: { notIn: ['ENTREGADA', 'CANCELADA'] } },
          orderBy: { creadaEn: 'desc' },
          select: { id: true, numero: true },
        },
      },
    });
    if (!moto) return null;
    return {
      propietarioId: moto.cliente.usuarioId,
      tallerId: moto.tallerId,
      ordenesAbiertas: moto.ordenes,
    };
  }

  async ordenPorNumero(token: string, numero: number): Promise<OrdenDelEnlace | null> {
    if (!tokenEnlaceValido(token)) return null;
    const moto = await this.prisma.moto.findFirst({
      where: motoDelEnlace(token),
      select: {
        tallerId: true,
        cliente: { select: { usuarioId: true } },
        ordenes: { where: { numero }, select: { id: true } },
      },
    });
    const orden = moto?.ordenes[0];
    if (!moto || !orden) return null;
    return {
      propietarioId: moto.cliente.usuarioId,
      tallerId: moto.tallerId,
      ordenId: orden.id,
    };
  }
}
