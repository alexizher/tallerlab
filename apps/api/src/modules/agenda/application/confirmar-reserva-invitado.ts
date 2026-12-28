import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  ALTA_INVITADO,
  type AltaInvitado,
  CIFRADOR,
  type Cifrador,
  type ErrorAltaInvitado,
  RELOJ,
  type Reloj,
  Result,
} from '../../../shared/domain/index.js';
import {
  AVISO_RESERVA_INVITADO,
  type AvisoReservaInvitado,
  SOLICITUDES_INVITADO,
  type SolicitudesInvitado,
} from '../domain/puertos.js';
import { comprobarCupoLibre, type ErrorCupoLibre } from './cupo-libre.js';
import { type ErrorCrearReserva, CrearReserva } from './crear-reserva.js';
import { ConsultarDisponibilidad } from './disponibilidad.js';
import { hashDeToken } from './solicitar-reserva-invitado.js';

export interface ReservaInvitadoCreada {
  readonly id: string;
  readonly inicio: Date;
  /** Token del enlace de la moto (`/m/<token>`). */
  readonly token: string;
}

export type ErrorConfirmarInvitado =
  ErrorAltaInvitado | ErrorCrearReserva | ErrorCupoLibre | 'ENLACE_INVALIDO';

/**
 * Segundo paso: quien abre el enlace del correo demostró que controla ese buzón. Aquí sí se
 * crean la ficha, la moto y la reserva, con los mismos cupos que la reserva con sesión. El
 * enlace sirve una sola vez; los conflictos (placa de otro, correo del personal, hora ocupada)
 * se le dicen a esa persona, no a quien hizo la solicitud.
 */
@Injectable()
export class ConfirmarReservaInvitado {
  private readonly logger = new Logger(ConfirmarReservaInvitado.name);

  constructor(
    private readonly disponibilidad: ConsultarDisponibilidad,
    @Inject(SOLICITUDES_INVITADO) private readonly solicitudes: SolicitudesInvitado,
    @Inject(ALTA_INVITADO) private readonly alta: AltaInvitado,
    private readonly reservar: CrearReserva,
    @Inject(AVISO_RESERVA_INVITADO) private readonly aviso: AvisoReservaInvitado,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  async ejecutar(entrada: {
    tallerId: string;
    token: string;
  }): Promise<Result<ReservaInvitadoCreada, ErrorConfirmarInvitado>> {
    const datos = await this.solicitudes.reclamar(hashDeToken(entrada.token), this.reloj.ahora());
    if (!datos) return Result.fail('ENLACE_INVALIDO');
    const inicio = new Date(datos.inicio);
    const paqueteId = datos.paqueteId ?? undefined;

    const libre = await comprobarCupoLibre(this.disponibilidad, paqueteId, inicio);
    if (!libre.ok) return libre;
    const invitado = await this.alta.ejecutar({
      tallerId: entrada.tallerId,
      nombre: datos.nombre,
      email: datos.email,
      telefono: datos.telefonoCifrado ? this.cifrador.descifrar(datos.telefonoCifrado) : undefined,
      placa: datos.placa,
      marca: datos.marca,
      modelo: datos.modelo,
      anio: datos.anio,
      motor: datos.motor,
      cilindraje: datos.cilindraje,
      kmActual: datos.kmActual,
    });
    if (!invitado.ok) return invitado;

    const reserva = await this.reservar.ejecutar({
      actor: invitado.value.actor,
      motoId: invitado.value.motoId,
      paqueteId,
      motivo: datos.motivo ?? undefined,
      inicio,
      origen: datos.origen,
    });
    if (!reserva.ok) return reserva;

    const { token } = invitado.value;
    await this.avisarSeguimiento(datos.email, inicio, token);
    return Result.ok({ id: reserva.value, inicio, token });
  }

  /** La reserva ya está hecha y el enlace sale en pantalla: si el correo falla, queda en el registro. */
  private async avisarSeguimiento(email: string, inicio: Date, token: string): Promise<void> {
    try {
      await this.aviso.enviarSeguimiento({ email, inicio, token });
    } catch (error) {
      this.logger.warn(
        `No se pudo enviar el enlace de seguimiento: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
