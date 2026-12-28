import type { Prisma } from '../../../generated/prisma/client.js';
import type { DomainEvent } from '../../../shared/domain/index.js';
import type { OutboxWriter } from '../../../shared/outbox/index.js';
import { EstadoOrdenCambiado, type LineaOrden, type Orden } from '../domain/orden.js';
import { VersionDesactualizadaError } from '../domain/puertos.js';
import { ContextoTaller } from '../../../shared/infrastructure/taller/contexto-taller.js';

/**
 * Dentro de una transacción: guarda el estado de la orden si nadie la cambió
 * desde que se leyó (sube la versión), agrega líneas nuevas al total, escribe
 * el historial y deja los eventos en el outbox.
 */
export async function persistirOrden(
  tx: Prisma.TransactionClient,
  outbox: OutboxWriter,
  orden: Orden,
  eventos: readonly DomainEvent[],
  lineasNuevas: readonly LineaOrden[] = [],
): Promise<void> {
  const aumento = lineasNuevas.reduce((suma, l) => suma + l.cantidad * l.precioUnitario, 0);
  const { count } = await tx.orden.updateMany({
    where: { id: orden.id, version: orden.version },
    data: {
      estado: orden.estado,
      mecanicoId: orden.mecanicoId,
      version: { increment: 1 },
      ...(aumento > 0 ? { total: { increment: aumento } } : {}),
    },
  });
  if (count === 0) throw new VersionDesactualizadaError();
  const tallerId = ContextoTaller.actual();
  if (lineasNuevas.length > 0) {
    await tx.lineaOrden.createMany({
      data: lineasNuevas.map((l) => ({ ...l, ordenId: orden.id, tallerId })),
    });
  }
  const cambios = eventos.filter((e): e is EstadoOrdenCambiado => e instanceof EstadoOrdenCambiado);
  await tx.historialEstadoOrden.createMany({
    data: cambios.map((c) => ({
      tallerId,
      ordenId: orden.id,
      de: c.payload.de,
      a: c.payload.a,
      usuarioId: c.payload.actorId,
      en: c.occurredAt,
    })),
  });
  await outbox.append(tx, eventos);
}
