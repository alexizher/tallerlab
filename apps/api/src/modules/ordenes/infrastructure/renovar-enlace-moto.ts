import type { Prisma } from '../../../generated/prisma/client.js';
import { vencimientoEnlace } from '../../../shared/domain/index.js';

/**
 * Dentro de la transacción de abrir o entregar una orden: el enlace de esa moto vuelve a
 * valer 90 días desde ahora. Una moto sin enlace sigue sin él, y uno revocado (hash nulo)
 * no revive: para eso el taller genera uno nuevo.
 */
export async function renovarEnlaceMoto(
  tx: Prisma.TransactionClient,
  motoId: string,
  ahora: Date = new Date(),
): Promise<void> {
  await tx.moto.updateMany({
    where: { id: motoId, enlaceHash: { not: null } },
    data: { enlaceVenceEn: vencimientoEnlace(ahora) },
  });
}
