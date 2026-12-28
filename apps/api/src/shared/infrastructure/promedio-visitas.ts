import type { PrismaTaller } from './prisma/prisma-taller.service.js';
import { promedioVisitas } from '../domain/vida-instalada.js';
export async function promedioDeVisitas(
  prisma: Pick<PrismaTaller, 'orden'>,
  motoId: string,
): Promise<number | null> {
  const visitas = await prisma.orden.findMany({
    where: { motoId },
    select: { kmIngreso: true, creadaEn: true },
    orderBy: { creadaEn: 'desc' },
    take: 2,
  });
  return promedioVisitas(visitas);
}
