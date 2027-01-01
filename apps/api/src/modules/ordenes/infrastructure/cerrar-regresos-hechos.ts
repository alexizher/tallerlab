import type { Prisma } from '../../../generated/prisma/client.js';
import { REGRESO_ABIERTO } from '../../../shared/infrastructure/regreso-abierto.js';

/** Si la orden que se entrega trae el mismo servicio, el regreso que estaba pendiente se cumplió. */
export async function cerrarRegresosHechos(
  tx: Prisma.TransactionClient,
  orden: { readonly id: string; readonly motoId: string },
  ahora: Date,
): Promise<void> {
  const hechos = await tx.lineaOrden.findMany({
    where: { ordenId: orden.id, tipo: 'MANO_OBRA' },
    select: { descripcion: true },
  });
  if (hechos.length === 0) return;
  await tx.lineaOrden.updateMany({
    where: {
      ...REGRESO_ABIERTO,
      ordenId: { not: orden.id },
      orden: { motoId: orden.motoId, estado: 'ENTREGADA' },
      descripcion: { in: hechos.map((l) => l.descripcion), mode: 'insensitive' },
    },
    data: { regresoCerradoEn: ahora },
  });
}
