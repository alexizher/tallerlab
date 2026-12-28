import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../shared/domain/index.js';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { type OutboxEvent, SubscriberRegistry } from '../../../shared/outbox/index.js';
import { promedioDeVisitas } from '../../../shared/infrastructure/promedio-visitas.js';

/**
 * El km que se anota al recibir la moto es una lectura del odómetro: actualiza la moto
 * y recalcula el km diario con la lectura anterior.
 */
@Injectable()
export class KmIngresoSuscriptor implements OnModuleInit {
  readonly name = 'clientes.actualizar_km_moto';
  readonly eventType = 'ordenes.orden_recibida';

  constructor(
    @Inject(PrismaTaller) private readonly prisma: PrismaTaller,
    private readonly registro: SubscriberRegistry,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  onModuleInit(): void {
    this.registro.register(this);
  }

  async handle(evento: OutboxEvent): Promise<void> {
    const { motoId, kmIngreso } = evento.payload;
    if (typeof motoId !== 'string' || typeof kmIngreso !== 'number') return;
    const moto = await this.prisma.moto.findUnique({
      where: { id: motoId },
      select: { kmActual: true, kmActualEn: true, kmDiario: true },
    });
    if (!moto || moto.kmActual > kmIngreso) return;
    const ahora = this.reloj.ahora();
    const medido = await promedioDeVisitas(this.prisma, motoId);
    const kmDiario = medido ?? (moto.kmDiario === null ? null : Number(moto.kmDiario));
    // La condición sobre el km evita pisar una lectura más nueva que llegó entre medio.
    await this.prisma.moto.updateMany({
      where: { id: motoId, kmActual: { lte: kmIngreso } },
      data: { kmActual: kmIngreso, kmActualEn: ahora, kmDiario },
    });
  }
}
