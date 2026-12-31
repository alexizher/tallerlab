import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Reloj } from '../../../shared/domain/index.js';
import type { Env } from '../../../shared/infrastructure/config/env.js';
import type { PrismaPlataforma } from '../../../shared/infrastructure/prisma/prisma-plataforma.service.js';
import type { ConfirmacionPagoSim } from '../domain/checkout.js';
import type { PasarelaPago } from '../domain/pasarela-pago.js';
import { validarFirmaPagoSim } from './pagosim/firma.js';
import { registrarCobro } from './registro-cobros.js';
import { resolverCobro } from './resolver-cobro.js';

interface Contexto {
  readonly prisma: PrismaPlataforma;
  readonly env: Env;
  readonly pasarela: PasarelaPago;
  readonly reloj: Reloj;
}

/** Valida la firma del webhook, vuelve a consultar el pago en PagoSim y lo aplica. */
export async function verificarYAplicar(
  { prisma, env, pasarela, reloj }: Contexto,
  confirmacion: ConfirmacionPagoSim,
): Promise<void> {
  if (env.PAYMENTS_PROVIDER !== 'pagosim') {
    throw new NotFoundException('No hay confirmaciones PagoSim habilitadas.');
  }
  const custId = env.PAGOSIM_P_CUST_ID_CLIENTE;
  const pKey = env.PAGOSIM_P_KEY;
  if (confirmacion.prueba !== env.PAGOSIM_TEST) {
    throw new BadRequestException('El modo de prueba de la confirmación no coincide.');
  }
  if (
    !custId ||
    !pKey ||
    !validarFirmaPagoSim(
      custId,
      pKey,
      {
        x_ref_pagosim: confirmacion.refPagoSim,
        x_transaction_id: confirmacion.transaccionId,
        x_amount: confirmacion.monto,
        x_currency_code: confirmacion.moneda,
      },
      confirmacion.firma,
    )
  ) {
    throw new BadRequestException('La firma de la confirmación PagoSim no es válida.');
  }

  const cobro = await prisma.cobro.findUnique({
    where: { bill: confirmacion.bill },
    select: {
      id: true,
      tallerId: true,
      periodoInicio: true,
      periodoFin: true,
      plan: true,
      valorCop: true,
      estado: true,
      refPagoSim: true,
    },
  });
  if (!cobro) throw new NotFoundException('No existe el cobro de esa factura.');
  if (Number(confirmacion.monto) !== cobro.valorCop || confirmacion.moneda !== 'COP') {
    throw new BadRequestException('El monto o la moneda de la confirmación no coincide.');
  }
  // La referencia identifica el pago. PagoSim cambia x_transaction_id al resolver uno retenido.
  if (cobro.refPagoSim && cobro.refPagoSim !== confirmacion.refPagoSim) {
    throw new ConflictException('La factura ya está asociada a otra referencia.');
  }

  const resultado = await pasarela.consultar(confirmacion.refPagoSim);
  if (resultado.estado === 'DESCONOCIDO') {
    throw new ServiceUnavailableException('PagoSim aún no permite verificar la transacción.');
  }
  const pruebaEsperada = env.PAGOSIM_TEST;
  if (
    resultado.bill !== confirmacion.bill ||
    Number(resultado.monto) !== cobro.valorCop ||
    resultado.moneda !== 'COP' ||
    resultado.refPagoSim !== confirmacion.refPagoSim ||
    resultado.transaccionId !== confirmacion.transaccionId ||
    resultado.prueba !== pruebaEsperada
  ) {
    throw new BadRequestException('Los datos consultados a PagoSim no coinciden con el cobro.');
  }

  // Llega aquí con la firma válida y los datos iguales a los que consultó en PagoSim.
  registrarCobro('confirmacion-recibida', {
    bill: confirmacion.bill,
    estado: resultado.estado,
    refPagoSim: confirmacion.refPagoSim,
    prueba: confirmacion.prueba,
    verificado: true,
  });
  const ahora = reloj.ahora();
  const estado = resultado.estado;
  const terminal =
    estado === 'APROBADO' || estado === 'RECHAZADO' || estado === 'FALLIDO' ? estado : 'PENDIENTE';
  await resolverCobro(
    prisma,
    cobro.id,
    cobro.tallerId,
    {
      razon: resultado.razon ?? null,
      estado: terminal,
      refPagoSim: confirmacion.refPagoSim,
      transaccionId: confirmacion.transaccionId,
      tardia: true,
    },
    ahora,
  );
}
