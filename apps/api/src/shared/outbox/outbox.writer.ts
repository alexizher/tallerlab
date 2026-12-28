import { Injectable } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import type { DomainEvent } from '../domain/index.js';
import { ContextoTaller } from '../infrastructure/taller/contexto-taller.js';

/** Guarda eventos en el outbox dentro de la transacción del repositorio. */
@Injectable()
export class OutboxWriter {
  async append(tx: Prisma.TransactionClient, events: readonly DomainEvent[]): Promise<void> {
    if (events.length === 0) return;
    const tallerId = ContextoTaller.actual();
    await tx.outbox.createMany({
      data: events.map((event) => ({
        tallerId,
        id: event.id,
        tipo: event.type,
        agregadoId: event.aggregateId,
        payload: event.payload as Prisma.InputJsonObject,
        ocurridoEn: event.occurredAt,
      })),
    });
  }
}
