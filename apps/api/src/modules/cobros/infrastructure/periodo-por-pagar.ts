import { ConflictException } from '@nestjs/common';
import type { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import type { EntradaCheckout } from '../domain/checkout.js';
import { siguientePeriodo } from '../domain/reglas-cobro.js';

/** Un cobro sin referencia de PagoSim deja de impedir otro pago cuando pasa este tiempo. */
const ESPERA_SIN_REFERENCIA_MS = 24 * 60 * 60_000;

/**
 * Un cobro sin confirmar impide otro del mismo periodo. Sin cobertura vigente cada intento empieza
 * en otro instante: ahí cuenta hasta resolverse si tiene referencia, o un día si no la tiene.
 */
export const sinConfirmar = (inicio: Date, ahora: Date) => [
  { estado: 'PENDIENTE' as const, periodoInicio: inicio },
  { estado: 'PENDIENTE' as const, refPagoSim: { not: null } },
  {
    estado: 'PENDIENTE' as const,
    creadoEn: { gt: new Date(ahora.getTime() - ESPERA_SIN_REFERENCIA_MS) },
  },
];

/** La fecha más lejana entre la prueba gratis y lo ya pagado. */
export function coberturaDe(...fechas: readonly (Date | null | undefined)[]): Date | null {
  return fechas
    .filter((fecha): fecha is Date => fecha !== null && fecha !== undefined)
    .reduce<Date | null>((maximo, fecha) => (!maximo || fecha > maximo ? fecha : maximo), null);
}

/** El periodo que sigue, si la persona vio la cobertura actual y no hay otro pago en curso. */
export async function periodoPorPagar(
  db: Pick<PrismaPlataforma, 'cobro' | 'periodoPagado'>,
  { tallerId, coberturaHasta }: EntradaCheckout,
  pruebaHasta: Date | null,
  ahora: Date,
) {
  const ultimoPeriodo = await db.periodoPagado.findFirst({
    where: { tallerId },
    orderBy: { fin: 'desc' },
    select: { fin: true },
  });
  const cobertura = coberturaDe(ultimoPeriodo?.fin, pruebaHasta);
  // Si la cobertura cambió, otro pago entró después de que la persona abrió la página.
  if ((cobertura?.getTime() ?? null) !== (coberturaHasta?.getTime() ?? null)) {
    throw new ConflictException(
      'La cobertura del taller cambió, quizá por un pago que ya entró. Revisa el historial antes de pagar.',
    );
  }
  const periodo = siguientePeriodo(cobertura, ahora);
  const enCurso = await db.cobro.findFirst({
    where: {
      tallerId,
      OR: [
        { periodoInicio: periodo.inicio, estado: 'APROBADO' },
        ...sinConfirmar(periodo.inicio, ahora),
      ],
    },
    select: { id: true },
  });
  if (enCurso) {
    throw new ConflictException(
      'Ya hay un cobro en curso o aprobado. Espera su confirmación antes de pagar otra vez.',
    );
  }
  return periodo;
}
