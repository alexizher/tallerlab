import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type ConfirmarReservaInvitado,
  confirmarReservaInvitado,
  MENSAJE_SOLICITUD_INVITADA,
  reservaInvitado,
  type ReservaInvitadoCreada,
  type SolicitudInvitadaRecibida,
} from '@tallerlab/contracts';
import type { z } from 'zod';
import { Publico, TallerActual } from '../../../shared/infrastructure/auth/decoradores.js';
import { ZodValidationPipe } from '../../../shared/infrastructure/http/zod-validation.pipe.js';
import { ConTurnstile } from '../../../shared/infrastructure/http/turnstile.js';
import { ConfirmarReservaInvitado as ConfirmarCaso } from '../application/confirmar-reserva-invitado.js';
import { SolicitarReservaInvitado } from '../application/solicitar-reserva-invitado.js';
import { errorHttp } from './errores.js';

/** Mandan correos y crean fichas sin sesión: pocas por minuto y por IP. */
const LIMITE_SOLICITUD = { default: { ttl: 60_000, limit: 5 } };
const LIMITE_CONFIRMACION = { default: { ttl: 60_000, limit: 10 } };

@Controller('reservas/invitado')
export class ReservaInvitadoController {
  constructor(
    private readonly solicitar: SolicitarReservaInvitado,
    private readonly confirmar: ConfirmarCaso,
  ) {}

  /** No crea nada: manda un correo. La respuesta es la misma para cualquier correo y placa. */
  @Post()
  @ConTurnstile('/reservas/invitado')
  @Publico()
  @HttpCode(202)
  @Throttle(LIMITE_SOLICITUD)
  async pedir(
    @Body(new ZodValidationPipe(reservaInvitado)) dto: z.infer<typeof reservaInvitado>,
  ): Promise<SolicitudInvitadaRecibida> {
    const { aceptaTratamientoDatos, inicio, anio, ...datos } = dto;
    const resultado = await this.solicitar.ejecutar({
      ...datos,
      anio: anio ?? null,
      inicio: new Date(inicio),
    });
    if (!resultado.ok) throw errorHttp(resultado.error);
    return { mensaje: MENSAJE_SOLICITUD_INVITADA };
  }

  @Post('confirmar')
  @Publico()
  @HttpCode(201)
  @Throttle(LIMITE_CONFIRMACION)
  async confirmarCita(
    @Body(new ZodValidationPipe(confirmarReservaInvitado)) dto: ConfirmarReservaInvitado,
    @TallerActual() tallerId: string,
  ): Promise<ReservaInvitadoCreada> {
    const resultado = await this.confirmar.ejecutar({ tallerId, token: dto.token });
    if (!resultado.ok) throw errorHttp(resultado.error);
    return { ...resultado.value, inicio: resultado.value.inicio.toISOString() };
  }
}
