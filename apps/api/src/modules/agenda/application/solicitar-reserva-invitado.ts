import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { atiende, type OrigenReserva, tipoDeVehiculo, type TipoMotor } from '@tallerlab/contracts';
import {
  CIFRADOR,
  type Cifrador,
  RELOJ,
  type Reloj,
  Result,
  VEHICULOS_TALLER,
  type VehiculosTaller,
} from '../../../shared/domain/index.js';
import {
  AVISO_RESERVA_INVITADO,
  type AvisoReservaInvitado,
  SOLICITUDES_INVITADO,
  type SolicitudesInvitado,
} from '../domain/puertos.js';
import { comprobarCupoLibre, type ErrorCupoLibre } from './cupo-libre.js';
import { ConsultarDisponibilidad } from './disponibilidad.js';

const MIN = 60_000;
/** Cuánto vive el enlace del correo. */
export const VIGENCIA_SOLICITUD_MIN = 30;
/** Solicitudes por correo en esa misma ventana. */
export const MAX_SOLICITUDES_POR_CORREO = 3;
const BYTES_TOKEN = 24;
const DIA_MS = 86_400_000;

export const hashDeToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');

export interface SolicitudInvitadoEntrada {
  readonly nombre: string;
  readonly email: string;
  readonly telefono?: string | undefined;
  readonly placa: string;
  readonly marca: string;
  readonly modelo: string;
  readonly anio: number | null;
  readonly motor?: TipoMotor | null | undefined;
  readonly cilindraje: number | null;
  readonly kmActual: number;
  readonly paqueteId?: string | undefined;
  readonly motivo?: string | undefined;
  readonly inicio: Date;
  readonly origen?: OrigenReserva | undefined;
}

/**
 * Primer paso de reservar sin cuenta: guarda lo pedido y manda un correo para confirmar. No crea
 * usuario, cliente, moto ni reserva: quien escribe un correo ajeno no consigue nada sin abrir
 * ese buzón. Responde igual exista o no el correo y la placa, y también cuando se pasó del
 * límite de solicitudes de ese correo (entonces no manda nada).
 */
@Injectable()
export class SolicitarReservaInvitado {
  private readonly logger = new Logger(SolicitarReservaInvitado.name);

  constructor(
    private readonly disponibilidad: ConsultarDisponibilidad,
    @Inject(SOLICITUDES_INVITADO) private readonly solicitudes: SolicitudesInvitado,
    @Inject(AVISO_RESERVA_INVITADO) private readonly aviso: AvisoReservaInvitado,
    @Inject(CIFRADOR) private readonly cifrador: Cifrador,
    @Inject(RELOJ) private readonly reloj: Reloj,
    @Inject(VEHICULOS_TALLER) private readonly vehiculos: VehiculosTaller,
  ) {}

  async ejecutar(
    entrada: SolicitudInvitadoEntrada,
  ): Promise<Result<void, ErrorCupoLibre | 'PLACA_INVALIDA' | 'TIPO_NO_ATENDIDO'>> {
    const tipo = tipoDeVehiculo(entrada.placa);
    if (!tipo) return Result.fail('PLACA_INVALIDA');
    // Depende solo del formato de la placa: no dice si está registrada.
    if (!atiende(await this.vehiculos.atendidos(), tipo)) return Result.fail('TIPO_NO_ATENDIDO');
    const libre = await comprobarCupoLibre(this.disponibilidad, entrada.paqueteId, entrada.inicio);
    if (!libre.ok) return libre;

    const ahora = this.reloj.ahora();
    const email = entrada.email.trim().toLowerCase();
    await this.solicitudes.purgar(new Date(ahora.getTime() - DIA_MS));
    const ventana = new Date(ahora.getTime() - VIGENCIA_SOLICITUD_MIN * MIN);
    if ((await this.solicitudes.contarDesde(email, ventana)) >= MAX_SOLICITUDES_POR_CORREO) {
      return Result.ok(undefined);
    }

    const token = randomBytes(BYTES_TOKEN).toString('base64url');
    await this.solicitudes.crear({
      email,
      hashToken: hashDeToken(token),
      creadaEn: ahora,
      expiraEn: new Date(ahora.getTime() + VIGENCIA_SOLICITUD_MIN * MIN),
      datos: {
        nombre: entrada.nombre.trim(),
        email,
        telefonoCifrado: entrada.telefono ? this.cifrador.cifrar(entrada.telefono) : null,
        placa: entrada.placa,
        marca: entrada.marca,
        modelo: entrada.modelo,
        anio: entrada.anio,
        motor: entrada.motor ?? null,
        cilindraje: entrada.cilindraje,
        kmActual: entrada.kmActual,
        paqueteId: entrada.paqueteId ?? null,
        motivo: entrada.motivo || null,
        inicio: entrada.inicio.toISOString(),
        origen: entrada.origen ?? 'WEB',
      },
    });
    try {
      await this.aviso.pedirConfirmacion({ email, inicio: entrada.inicio, token });
    } catch (error) {
      // La respuesta no cambia: avisar del fallo sería distinguir casos. Queda en el registro.
      this.logger.warn(
        `No se pudo enviar el correo de confirmación: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    return Result.ok(undefined);
  }
}
