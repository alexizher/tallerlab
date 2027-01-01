import { ConflictException } from '@nestjs/common';
import type { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import type { EstadoPagoSuscripcion } from '../domain/checkout.js';
import { aplicarPago } from './aplicar-pago.js';
import { trasFalloDeRenovacion } from './fallo-de-renovacion.js';
import { registrarCobro } from './registro-cobros.js';

interface Resolucion {
  readonly razon: string | null;
  readonly estado: EstadoPagoSuscripcion;
  readonly refPagoSim: string | null;
  readonly transaccionId: string | null;
  /** Llegó después de la respuesta del cobro: puede ser una renovación que se reintenta. */
  readonly tardia: boolean;
}

/** Guarda el resultado de un cobro pendiente y aplica el pago si quedó aprobado. */
export async function resolverCobro(
  prisma: PrismaPlataforma,
  cobroId: string,
  tallerId: string,
  resolucion: Resolucion,
  ahora: Date,
): Promise<EstadoPagoSuscripcion> {
  const { refPagoSim, transaccionId } = resolucion;
  const { cambio, ...actual } = await prisma.$transaction(async (tx) => {
    const actualizado = await tx.cobro.updateMany({
      where: { id: cobroId, estado: 'PENDIENTE' },
      data: {
        razon: resolucion.razon,
        estado: resolucion.estado,
        // Una respuesta sin datos no borra la referencia que ya trajo el webhook.
        ...(refPagoSim && { refPagoSim }),
        ...(transaccionId && { transaccionId }),
        revisarDesde: resolucion.estado === 'PENDIENTE' ? ahora : null,
        aplicadoEn: resolucion.estado === 'APROBADO' ? ahora : null,
      },
    });
    if (actualizado.count === 1 && resolucion.estado === 'APROBADO') {
      await aplicarPago(tx, tallerId, cobroId);
    }
    const fallo = resolucion.estado === 'RECHAZADO' || resolucion.estado === 'FALLIDO';
    if (actualizado.count === 1 && fallo && resolucion.tardia) {
      await trasFalloDeRenovacion(tx, tallerId, cobroId, ahora);
    }
    const actual = await tx.cobro.findUniqueOrThrow({
      where: { id: cobroId },
      select: { estado: true, bill: true, refPagoSim: true },
    });
    if (actualizado.count === 0 && refPagoSim && actual.refPagoSim !== refPagoSim) {
      throw new ConflictException('La factura ya fue resuelta con otra referencia.');
    }
    return { ...actual, cambio: actualizado.count === 1 };
  });
  if (cambio && actual.estado !== 'PENDIENTE') {
    registrarCobro('resuelto', {
      bill: actual.bill,
      estado: actual.estado,
      refPagoSim: actual.refPagoSim,
    });
  }
  return actual.estado;
}
