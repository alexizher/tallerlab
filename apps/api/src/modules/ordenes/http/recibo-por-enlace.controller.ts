import { Controller, Get, NotFoundException, Param, ParseIntPipe } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { ReciboOrden } from '@tallerlab/contracts';
import {
  PermitidoEnSoloLectura,
  Publico,
} from '../../../shared/infrastructure/auth/decoradores.js';
import { ConsultarRecibo } from '../application/consultar-recibo.js';

/** Igual que la vista del enlace: público, así que no debe servir para probar tokens. */
const LIMITE_ENLACE = { default: { ttl: 60_000, limit: 30 } };

@Controller('publico/motos/:token/ordenes/:numero/recibo')
@Publico()
@PermitidoEnSoloLectura()
@Throttle(LIMITE_ENLACE)
export class ReciboPorEnlaceController {
  constructor(private readonly recibos: ConsultarRecibo) {}

  /** Recibo de una orden entregada de la moto del enlace. */
  @Get()
  async recibo(
    @Param('token') token: string,
    @Param('numero', ParseIntPipe) numero: number,
  ): Promise<ReciboOrden> {
    const resultado = await this.recibos.porEnlace(token, numero);
    if (!resultado.ok) throw new NotFoundException('Este enlace ya no funciona');
    return resultado.value;
  }
}
