import type { Prisma } from '../../../generated/prisma/client.js';

/**
 * Siguiente número de orden del taller. Bloquea la fila del taller hasta el fin de la
 * transacción: dos órdenes del mismo taller no reciben el mismo número, y las de talleres
 * distintos no se esperan entre sí.
 */
export async function siguienteNumeroOrden(
  tx: Prisma.TransactionClient,
  tallerId: string,
): Promise<number> {
  await tx.$queryRaw`SELECT id FROM taller WHERE id = ${tallerId}::uuid FOR UPDATE`;
  const { _max } = await tx.orden.aggregate({ where: { tallerId }, _max: { numero: true } });
  return (_max.numero ?? 0) + 1;
}
