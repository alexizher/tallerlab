import { Controller, Get, Param } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { VistaPublicaMoto } from '@tallerlab/contracts';
import {
  PermitidoEnSoloLectura,
  Publico,
} from '../../../shared/infrastructure/auth/decoradores.js';
import { EnlaceMoto } from '../application/enlace-moto.js';
import { errorHttp } from './errores.js';

/** Límite estricto: el enlace es público y no debe servir para probar tokens a ciegas. */
const LIMITE_ENLACE = { default: { ttl: 60_000, limit: 30 } };

@Controller('publico/motos')
@PermitidoEnSoloLectura()
export class EnlacePublicoController {
  constructor(private readonly enlace: EnlaceMoto) {}

  @Get(':token')
  @Publico()
  @Throttle(LIMITE_ENLACE)
  async ver(@Param('token') token: string): Promise<VistaPublicaMoto> {
    const resultado = await this.enlace.ver(token);
    if (!resultado.ok) throw errorHttp('ENLACE_NO_EXISTE');
    return resultado.value;
  }
}
