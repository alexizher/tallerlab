import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { PrismaTaller } from '../../../shared/infrastructure/prisma/prisma-taller.service.js';
import { type OutboxEvent, SubscriberRegistry } from '../../../shared/outbox/index.js';

/** Cuando la moto llega al taller, su reserva se da por cumplida. */
@Injectable()
export class ReservaCumplidaSuscriptor implements OnModuleInit {
  readonly name = 'agenda.marcar_reserva_cumplida';
  readonly eventType = 'ordenes.orden_recibida';

  constructor(
    @Inject(PrismaTaller) private readonly prisma: PrismaTaller,
    private readonly registro: SubscriberRegistry,
  ) {}

  onModuleInit(): void {
    this.registro.register(this);
  }

  async handle(evento: OutboxEvent): Promise<void> {
    const reservaId = evento.payload['reservaId'];
    if (typeof reservaId !== 'string') return;
    await this.prisma.reserva.updateMany({
      where: { id: reservaId, estado: 'ACTIVA' },
      data: { estado: 'CUMPLIDA' },
    });
  }
}
