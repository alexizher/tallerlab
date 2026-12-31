import type { Prisma } from '../../../generated/prisma/client.js';
import { siguientePeriodo } from '../domain/reglas-cobro.js';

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
  // Un pago que se confirma tarde puede coincidir con otro ya aplicado: su mes va después.
  const solapado = await tx.periodoPagado.findFirst({
    where: { tallerId, inicio: { lt: cobro.periodoFin }, fin: { gt: cobro.periodoInicio } },
    select: { id: true },
  });
  const ultimo = solapado
    ? await tx.periodoPagado.findFirst({
        where: { tallerId },
        orderBy: { fin: 'desc' },
        select: { fin: true },
      })
    : null;
  const { inicio, fin } = ultimo
    ? siguientePeriodo(ultimo.fin, cobro.periodoInicio)
    : { inicio: cobro.periodoInicio, fin: cobro.periodoFin };
  await tx.periodoPagado.create({
    data: {
      tallerId,
      cobroId,
      inicio,
      fin,
      plan: cobro.plan,
      ...(cobro.condiciones === null ? {} : { condiciones: cobro.condiciones }),
    },
  });
  // Un pago no levanta una suspensión: eso lo decide la plataforma.
  await tx.taller.updateMany({
    where: { id: tallerId, estado: { not: 'SUSPENDIDO' } },
    data: { estado: 'ACTIVO' },
  });
  // El plan programado que se acaba de pagar pasa a ser el del taller.
  await tx.taller.updateMany({
    where: { id: tallerId, planSiguiente: cobro.plan },
    data: { plan: cobro.plan, planSiguiente: null },
  });
}
