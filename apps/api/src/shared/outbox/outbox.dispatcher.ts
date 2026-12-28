import { ReintentarEvento } from '../domain/reintentar-evento.js';
import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaPlataforma } from '../infrastructure/prisma/prisma-plataforma.service.js';
import { ContextoTaller } from '../infrastructure/taller/contexto-taller.js';
import type { OutboxEvent } from './event-subscriber.js';
import { SubscriberRegistry } from './subscriber-registry.js';

export const MAX_ATTEMPTS = 10;
const BATCH_SIZE = 20;
const TRANSACTION_TIMEOUT_MS = 30_000;
/** Primera espera tras un fallo; se duplica en cada intento hasta ESPERA_MAXIMA_MS. */
const ESPERA_INICIAL_MS = 30_000;
const ESPERA_MAXIMA_MS = 60 * 60_000;

/**
 * Cuánto esperar antes del intento siguiente. Así una caída de unos minutos del
 * proveedor de correo o de WhatsApp no gasta los 10 intentos en segundos.
 */
export function esperaTrasFallo(intentos: number): number {
  return Math.min(ESPERA_INICIAL_MS * 2 ** (intentos - 1), ESPERA_MAXIMA_MS);
}

interface OutboxRow {
  id: string;
  taller_id: string;
  tipo: string;
  agregado_id: string;
  payload: Record<string, unknown>;
  ocurrido_en: Date;
  intentos: number;
}

@Injectable()
export class OutboxDispatcher {
  private readonly logger = new Logger(OutboxDispatcher.name);

  constructor(
    private readonly prisma: PrismaPlataforma,
    private readonly registry: SubscriberRegistry,
  ) {}

  /** Despacha un lote. Devuelve cuántos eventos tomó. */
  async dispatchBatch(): Promise<number> {
    return this.prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<OutboxRow[]>`
          SELECT id, taller_id, tipo, agregado_id, payload, ocurrido_en, intentos
          FROM outbox
          WHERE procesado_en IS NULL AND fallido_en IS NULL
            AND (proximo_intento_en IS NULL OR proximo_intento_en <= now())
          ORDER BY ocurrido_en
          LIMIT ${BATCH_SIZE}
          FOR UPDATE SKIP LOCKED`;
        for (const row of rows) {
          await this.dispatchOne(tx, row);
        }
        return rows.length;
      },
      { timeout: TRANSACTION_TIMEOUT_MS },
    );
  }

  private async dispatchOne(tx: Prisma.TransactionClient, row: OutboxRow): Promise<void> {
    const event: OutboxEvent = {
      id: row.id,
      type: row.tipo,
      aggregateId: row.agregado_id,
      payload: row.payload,
      occurredAt: row.ocurrido_en,
    };
    const done = await tx.eventoProcesado.findMany({
      where: { eventoId: row.id },
      select: { suscriptor: true },
    });
    const doneNames = new Set(done.map((d) => d.suscriptor));
    const pending = this.registry.forType(row.tipo).filter((s) => !doneNames.has(s.name));

    const errors: string[] = [];
    let esperaProveedor = 0;
    for (const subscriber of pending) {
      try {
        // Cada evento corre en el taller que lo produjo.
        await ContextoTaller.ejecutar(row.taller_id, () => subscriber.handle(event));
        await tx.eventoProcesado.create({
          data: { eventoId: row.id, suscriptor: subscriber.name },
        });
      } catch (error) {
        if (error instanceof ReintentarEvento)
          esperaProveedor = Math.max(esperaProveedor, error.esperaMs);
        const message = error instanceof Error ? error.message : String(error);
        errors.push(`${subscriber.name}: ${message}`);
        this.logger.error(`Evento ${row.id} (${row.tipo}) falló en ${subscriber.name}: ${message}`);
      }
    }

    if (errors.length === 0) {
      await tx.outbox.update({ where: { id: row.id }, data: { procesadoEn: new Date() } });
      return;
    }
    const attempts = row.intentos + 1;
    await tx.outbox.update({
      where: { id: row.id },
      data: {
        intentos: attempts,
        ultimoError: errors.join('\n'),
        fallidoEn: attempts >= MAX_ATTEMPTS ? new Date() : null,
        proximoIntentoEn: new Date(
          Date.now() + Math.max(esperaTrasFallo(attempts), esperaProveedor),
        ),
      },
    });
  }
}
