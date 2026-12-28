import type { Prisma } from '../../generated/prisma/client.js';
import type { OutboxWriter } from '../outbox/index.js';
import { costoPromedio, cruzoMinimo, StockInsuficienteError, stockTras } from '../domain/kardex.js';
import { StockBajoMinimo } from '../domain/stock-bajo-minimo.js';
import { ContextoTaller } from '../infrastructure/taller/contexto-taller.js';

export interface Movimiento {
  readonly repuestoId: string;
  readonly tipo: 'ENTRADA' | 'SALIDA' | 'AJUSTE';
  /** Cambio con signo sobre el stock. */
  readonly cambio: number;
  readonly costoUnitario?: number;
  readonly usuarioId: string;
  readonly motivo: string;
  readonly ordenId?: string;
  readonly proveedorId?: string;
  readonly lineaCompraId?: string;
}

/**
 * Único punto que cambia el stock. Bloquea la fila, así dos movimientos
 * simultáneos no calculan sobre el mismo saldo.
 */
export async function moverStock(
  tx: Prisma.TransactionClient,
  outbox: OutboxWriter,
  m: Movimiento,
): Promise<void> {
  await tx.$queryRaw`SELECT id FROM repuesto WHERE id = ${m.repuestoId}::uuid FOR UPDATE`;
  const r = await tx.repuesto.findUnique({ where: { id: m.repuestoId } });
  if (!r) throw new StockInsuficienteError(m.repuestoId);
  const antes = Number(r.stock);
  const costoActual = Number(r.costoPromedio);
  const stock = stockTras(m.repuestoId, antes, m.cambio);
  const costo = m.costoUnitario ?? costoActual;
  await tx.repuesto.update({
    where: { id: r.id },
    data: {
      stock,
      ...(m.tipo === 'ENTRADA'
        ? { costoPromedio: costoPromedio(antes, costoActual, m.cambio, costo) }
        : {}),
    },
  });
  await tx.movimientoInventario.create({
    data: {
      tallerId: ContextoTaller.actual(),
      repuestoId: r.id,
      tipo: m.tipo,
      cantidad: m.tipo === 'AJUSTE' ? m.cambio : Math.abs(m.cambio),
      costoUnitario: costo,
      usuarioId: m.usuarioId,
      motivo: m.motivo,
      ordenId: m.ordenId ?? null,
      proveedorId: m.proveedorId ?? null,
      lineaCompraId: m.lineaCompraId ?? null,
    },
  });
  const minimo = Number(r.stockMinimo);
  if (cruzoMinimo(antes, stock, minimo)) {
    await outbox.append(tx, [
      new StockBajoMinimo(r.id, { nombre: r.nombre, sku: r.sku, stock, stockMinimo: minimo }),
    ]);
  }
}
