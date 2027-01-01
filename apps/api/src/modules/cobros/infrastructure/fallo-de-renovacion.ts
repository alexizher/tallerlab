import type { Prisma } from '../../../generated/prisma/client.js';
import { despuesDeFallo, proximaRenovacion } from '../domain/reglas-cobro.js';

/**
 * Un cobro que PagoSim retuvo y rechazó después puede ser una renovación: programa su reintento o
 * deja el perfil en mora. Un primer pago, o uno anterior a la fecha de renovación, no se reintenta.
 */
export async function trasFalloDeRenovacion(
  tx: Pick<Prisma.TransactionClient, 'cobro' | 'perfilCobro' | 'periodoPagado' | 'taller'>,
  tallerId: string,
  cobroId: string,
  ahora: Date,
): Promise<void> {
  const perfil = await tx.perfilCobro.findUnique({
    where: { tallerId },
    select: { renovacionAuto: true, estado: true },
  });
  if (!perfil?.renovacionAuto || perfil.estado === 'CANCELADO') return;
  const cobertura = await tx.periodoPagado.findFirst({
    where: { tallerId },
    orderBy: { fin: 'desc' },
    select: { fin: true },
  });
  if (!cobertura) return;
  const taller = await tx.taller.findUniqueOrThrow({
    where: { id: tallerId },
    select: { pruebaHasta: true, gratisHasta: true },
  });
  const cobro = await tx.cobro.findUniqueOrThrow({
    where: { id: cobroId },
    select: { intento: true, creadoEn: true },
  });
  if (cobro.creadoEn < proximaRenovacion(cobertura.fin, taller)) return;

  const { tipo, proximoReintento } = despuesDeFallo(cobro.intento, ahora);
  if (tipo === 'EN_MORA') {
    await tx.perfilCobro.update({ where: { tallerId }, data: { estado: 'EN_MORA' } });
    return;
  }
  await tx.cobro.update({ where: { id: cobroId }, data: { proximoReintento } });
}
