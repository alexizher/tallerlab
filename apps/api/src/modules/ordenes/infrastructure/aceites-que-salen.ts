import { esAceiteDeMotor } from '@tallerlab/contracts';
import type { Prisma } from '../../../generated/prisma/client.js';

interface LineaEntregada {
  readonly descripcion: string;
  readonly repuesto: { readonly nombre: string } | null;
}

const esAceite = ({ descripcion, repuesto }: LineaEntregada): boolean =>
  esAceiteDeMotor(descripcion) || (repuesto !== null && esAceiteDeMotor(repuesto.nombre));

/** El aceite de motor que deja de contar porque la orden pone otro, sea de la marca que sea. */
export async function aceitesQueSalen(
  tx: Prisma.TransactionClient,
  motoId: string,
  lineas: readonly LineaEntregada[],
): Promise<string[]> {
  if (!lineas.some(esAceite)) return [];
  const puestos = await tx.repuestoInstalado.findMany({
    where: { motoId, reemplazadoEn: null },
    select: { id: true, descripcion: true, repuesto: { select: { nombre: true } } },
  });
  return puestos
    .filter((p) => esAceiteDeMotor(p.descripcion ?? p.repuesto?.nombre ?? ''))
    .map((p) => p.id);
}
