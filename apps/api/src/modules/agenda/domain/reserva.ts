import {
  AggregateRoot,
  DomainEvent,
  esPersonal,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import type { OrigenReserva } from '@tallerlab/contracts';
import type { Intervalo } from './cupos.js';

/** Un cliente cancela o reprograma hasta 2 horas antes; el personal, siempre. */
export const LIMITE_CAMBIOS_CLIENTE_MIN = 120;

export type EstadoReserva = 'ACTIVA' | 'CUMPLIDA' | 'CANCELADA' | 'NO_LLEGO';

/** Duración de una reserva sin paquete: una revisión para ver qué tiene la moto. */
export const MINUTOS_REVISION = 60;
export const NOMBRE_REVISION = 'Revisión';

export interface DatosReserva {
  readonly motoId: string;
  /** null: revisión, el cliente no sabe qué tiene la moto. */
  readonly paqueteId: string | null;
  readonly motivo: string | null;
  readonly bahiaId: string;
  readonly inicio: Date;
  readonly fin: Date;
  readonly estado: EstadoReserva;
  readonly origen: OrigenReserva;
  /** Cuándo dijo el cliente que va. Se borra si la cita cambia de hora. */
  readonly confirmadaEn?: Date | null;
}

export class ReservaCreada extends DomainEvent<{
  motoId: string;
  paqueteId: string | null;
  inicio: string;
}> {
  readonly type = 'agenda.reserva_creada';
}

export class ReservaCancelada extends DomainEvent<{ motoId: string; inicio: string }> {
  readonly type = 'agenda.reserva_cancelada';
}

export class ReservaReprogramada extends DomainEvent<{
  motoId: string;
  inicioAnterior: string;
  inicio: string;
}> {
  readonly type = 'agenda.reserva_reprogramada';
}

/** Falta un día para la cita: el cliente puede confirmarla, cambiarla o cancelarla. */
export class CitaManana extends DomainEvent<{ motoId: string; inicio: string }> {
  readonly type = 'agenda.cita_manana';
}

export type ErrorCambioReserva = 'NO_ESTA_ACTIVA' | 'FUERA_DE_PLAZO';

export class Reserva extends AggregateRoot {
  private constructor(
    id: string,
    private datos: DatosReserva,
  ) {
    super(id);
  }

  static programar(id: string, datos: Omit<DatosReserva, 'estado'>): Reserva {
    const reserva = new Reserva(id, { ...datos, estado: 'ACTIVA' });
    reserva.record(
      new ReservaCreada(id, {
        motoId: datos.motoId,
        paqueteId: datos.paqueteId,
        inicio: datos.inicio.toISOString(),
      }),
    );
    return reserva;
  }

  static desde(id: string, datos: DatosReserva): Reserva {
    return new Reserva(id, datos);
  }

  get estado(): DatosReserva {
    return this.datos;
  }

  cancelar(actor: UsuarioAutenticado, ahora: Date): Result<void, ErrorCambioReserva> {
    const permitido = this.puedeCambiar(actor, ahora);
    if (!permitido.ok) return permitido;
    this.datos = { ...this.datos, estado: 'CANCELADA' };
    this.record(
      new ReservaCancelada(this.id, {
        motoId: this.datos.motoId,
        inicio: this.datos.inicio.toISOString(),
      }),
    );
    return Result.ok(undefined);
  }

  /** Mueve la reserva a otro intervalo y bahía. La disponibilidad la valida quien llama. */
  reprogramar(
    actor: UsuarioAutenticado,
    nuevo: Intervalo & { bahiaId: string },
    ahora: Date,
  ): Result<void, ErrorCambioReserva> {
    const permitido = this.puedeCambiar(actor, ahora);
    if (!permitido.ok) return permitido;
    const inicioAnterior = this.datos.inicio.toISOString();
    this.datos = { ...this.datos, ...nuevo, confirmadaEn: null };
    this.record(
      new ReservaReprogramada(this.id, {
        motoId: this.datos.motoId,
        inicioAnterior,
        inicio: nuevo.inicio.toISOString(),
      }),
    );
    return Result.ok(undefined);
  }

  private puedeCambiar(actor: UsuarioAutenticado, ahora: Date): Result<void, ErrorCambioReserva> {
    if (this.datos.estado !== 'ACTIVA') return Result.fail('NO_ESTA_ACTIVA');
    if (esPersonal(actor)) return Result.ok(undefined);
    const minutosRestantes = (this.datos.inicio.getTime() - ahora.getTime()) / 60_000;
    return minutosRestantes >= LIMITE_CAMBIOS_CLIENTE_MIN
      ? Result.ok(undefined)
      : Result.fail('FUERA_DE_PLAZO');
  }
}
