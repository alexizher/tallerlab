import type { Prisma } from '../../../generated/prisma/client.js';

/** Abre el periodo de un cobro recién aprobado, con las condiciones con las que se cobró. */
export async function aplicarPago(
  tx: Pick<Prisma.TransactionClient, 'cobro' | 'periodoPagado' | 'taller'>,
  tallerId: string,
  cobroId: string,
): Promise<void> {
  const cobro = await tx.cobro.findUniqueOrThrow({
    where: { id: cobroId },
    select: { periodoInicio: true, periodoFin: true, plan: true, condiciones: true },
  });
  await tx.periodoPagado.create({
    data: {
      tallerId,
      cobroId,
      inicio: cobro.periodoInicio,
      fin: cobro.periodoFin,
      plan: cobro.plan,
      ...(cobro.condiciones === null ? {} : { condiciones: cobro.condiciones }),
    },
  });
  await tx.taller.update({ where: { id: tallerId }, data: { estado: 'ACTIVO' } });
  // El plan programado que se acaba de pagar pasa a ser el del taller.
  await tx.taller.updateMany({
    where: { id: tallerId, planSiguiente: cobro.plan },
    data: { plan: cobro.plan, planSiguiente: null },
  });
}
