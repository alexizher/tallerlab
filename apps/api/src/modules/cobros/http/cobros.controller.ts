import { Body, Controller, Get, HttpCode, Inject, Param, Post, Query, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { contactoDeCobro, datosPagador, tarjetaVisible } from '@tallerlab/contracts';
import { z } from 'zod';
import type { Request } from 'express';
import { ENV, type Env } from '../../../shared/infrastructure/config/env.js';
import {
  PermitidoEnSoloLectura,
  Roles,
  TallerActual,
} from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import {
  SERVICIO_CHECKOUT_SUSCRIPCION,
  type ServicioCheckoutSuscripcion,
} from '../domain/checkout.js';

export const checkout = datosPagador.safeExtend({
  contacto: contactoDeCobro,
  tokenTarjeta: z.string().trim().min(1).max(500),
  tarjeta: tarjetaVisible.optional(),
  aceptaRenovacion: z.literal(true),
  coberturaHasta: z.iso
    .datetime()
    .transform((fecha) => new Date(fecha))
    .nullable(),
});
const cursorHistorial = z.object({ cursor: z.uuid().optional() });

@Controller('cobros')
@Roles('ADMIN')
export class CobrosController {
  constructor(
    @Inject(SERVICIO_CHECKOUT_SUSCRIPCION)
    private readonly checkoutSuscripcion: ServicioCheckoutSuscripcion,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get('configuracion')
  configuracion(@TallerActual() tallerId: string) {
    return this.checkoutSuscripcion.configuracion(tallerId);
  }

  @Get('historial')
  historial(
    @TallerActual() tallerId: string,
    @Query(new ZodValidationPipe(cursorHistorial)) query: z.infer<typeof cursorHistorial>,
  ) {
    return this.checkoutSuscripcion.historial(tallerId, query.cursor);
  }

  @Post('cancelar-renovacion')
  @HttpCode(200)
  @PermitidoEnSoloLectura()
  async cancelarRenovacion(@TallerActual() tallerId: string) {
    await this.checkoutSuscripcion.cancelarRenovacion(tallerId);
    return { renovacionAuto: false };
  }

  @Post('activar-renovacion')
  @HttpCode(200)
  @PermitidoEnSoloLectura()
  async activarRenovacion(@TallerActual() tallerId: string) {
    await this.checkoutSuscripcion.activarRenovacion(tallerId);
    return { renovacionAuto: true };
  }

  @Post('preparar')
  @HttpCode(200)
  @PermitidoEnSoloLectura()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async preparar(@TallerActual() tallerId: string) {
    await this.checkoutSuscripcion.preparar(tallerId);
    return { listo: true };
  }

  @Post('checkout')
  @HttpCode(200)
  @PermitidoEnSoloLectura()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  pagar(
    @Body(new ZodValidationPipe(checkout)) entrada: z.infer<typeof checkout>,
    @TallerActual() tallerId: string,
    @Req() req: Request,
  ) {
    const base = this.env.APP_URL_POR_TALLER ? `https://${req.hostname}` : this.env.APP_URL;
    return this.checkoutSuscripcion.ejecutar({
      ...entrada,
      tallerId,
      ip: req.ip ?? '0.0.0.0',
      urlRespuesta: new URL('/suscripcion', base).href,
    });
  }

  @Get('estado/:bill')
  estado(@Param('bill') bill: string, @TallerActual() tallerId: string) {
    return this.checkoutSuscripcion.estado(tallerId, bill);
  }
}
