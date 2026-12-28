import { Body, Controller, Get, HttpCode, Inject, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { Publico } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import {
  SERVICIO_CHECKOUT_SUSCRIPCION,
  type ServicioCheckoutSuscripcion,
} from '../domain/checkout.js';

const entradaConfirmacion = z
  .object({
    x_ref_pagosim: z.string().trim().min(1).max(100),
    x_transaction_id: z.string().trim().min(1).max(100),
    x_amount: z
      .string()
      .trim()
      .regex(/^\d{1,12}(?:\.\d{1,2})?$/),
    x_currency_code: z.string().trim().length(3),
    x_signature: z
      .string()
      .trim()
      .regex(/^[a-f\d]{64}$/i),
    x_test_request: z
      .enum(['true', 'false', 'TRUE', 'FALSE'])
      .transform((valor) => valor.toLowerCase() === 'true'),
    x_id_invoice: z.string().trim().min(1).max(255).optional(),
    x_id_factura: z.string().trim().min(1).max(255).optional(),
  })
  .refine((datos) => datos.x_id_invoice || datos.x_id_factura, {
    message: 'Falta la factura del cobro',
    path: ['x_id_invoice'],
  })
  .transform((datos) => ({
    bill: datos.x_id_invoice ?? datos.x_id_factura!,
    refPagoSim: datos.x_ref_pagosim,
    transaccionId: datos.x_transaction_id,
    monto: datos.x_amount,
    moneda: datos.x_currency_code,
    firma: datos.x_signature,
    prueba: datos.x_test_request,
  }));

/** Webhook servidor a servidor de PagoSim; la firma y el estado canónico se validan antes de aplicar. */
@Controller('plataforma/cobros')
@Publico()
export class ConfirmacionPagoSimController {
  constructor(
    @Inject(SERVICIO_CHECKOUT_SUSCRIPCION)
    private readonly checkout: ServicioCheckoutSuscripcion,
  ) {}

  @Post('confirmacion')
  @HttpCode(200)
  async confirmar(
    @Body(new ZodValidationPipe(entradaConfirmacion)) dto: z.infer<typeof entradaConfirmacion>,
  ): Promise<{ readonly recibido: true }> {
    await this.checkout.confirmarPagoSim(dto);
    return { recibido: true };
  }

  @Get('confirmacion')
  @HttpCode(200)
  async confirmarPorQuery(
    @Query(new ZodValidationPipe(entradaConfirmacion)) dto: z.infer<typeof entradaConfirmacion>,
  ): Promise<{ readonly recibido: true }> {
    await this.checkout.confirmarPagoSim(dto);
    return { recibido: true };
  }
}
