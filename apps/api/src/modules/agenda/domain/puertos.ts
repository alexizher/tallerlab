import type { Horario, OrigenReserva, TipoMotor } from '@tallerlab/contracts';
import type { Ocupacion } from './cupos.js';
import type { DatosReserva, Reserva } from './reserva.js';

export interface ReservaVista extends DatosReserva {
  readonly id: string;
  readonly placa: string;
  readonly propietarioId: string;
  readonly paquete: string;
  readonly bahia: string;
}

export interface ReservaRepositorio {
  buscar(id: string): Promise<(ReservaVista & { reserva: Reserva }) | null>;
  /** Ocupaciones activas que se cruzan con el rango, sin contar la reserva indicada. */
  ocupaciones(desde: Date, hasta: Date, excepto?: string): Promise<readonly Ocupacion[]>;
  listar(filtro: {
    desde: Date;
    hasta: Date;
    propietarioId?: string;
  }): Promise<readonly ReservaVista[]>;
  /**
   * Guarda la reserva y sus eventos en una transacción. Lanza CupoOcupadoError
   * si la bahía se ocupó entre la consulta y el guardado, y MotoConReservaError
   * si la moto ya tiene otra reserva activa.
   */
  guardar(reserva: Reserva, nueva: boolean): Promise<void>;
  /**
   * Pasa a NO_LLEGO las reservas activas que terminaron antes de ese instante. Así solo las
   * futuras cuentan para la regla de una reserva activa por moto.
   */
  marcarNoLlegaron(antesDe: Date): Promise<void>;
  /**
   * Anota que el cliente va, solo si la cita sigue activa a la hora que vio. No toca nada más:
   * el taller pudo cancelarla o moverla al mismo tiempo. False si ya no está así.
   */
  confirmar(id: string, inicioVisto: Date, ahora: Date): Promise<boolean>;
  /** Deja un evento CitaManana por cada reserva activa que empieza en [desde, hasta). */
  programarRecordatorios(desde: Date, hasta: Date): Promise<number>;
}

export interface DatosAgenda {
  horario(): Promise<Horario | null>;
  paquete(id: string): Promise<{ minutosEstimados: number; activo: boolean } | null>;
  bahiasActivas(): Promise<readonly string[]>;
  moto(id: string): Promise<{ propietarioId: string } | null>;
  /** Días que bloqueó el taller en el rango, fecha AAAA-MM-DD → motivo. */
  diasBloqueados(desde: string, hasta: string): Promise<ReadonlyMap<string, string>>;
}

/** Escritura de los días que el taller bloquea a mano. */
export interface DiasCerradosRepositorio {
  cerrar(fecha: string, motivo: string): Promise<void>;
  abrir(fecha: string): Promise<void>;
}
export const DIAS_CERRADOS = Symbol('DIAS_CERRADOS');

export class CupoOcupadoError extends Error {
  constructor() {
    super('La bahía ya está ocupada en ese horario');
    this.name = 'CupoOcupadoError';
  }
}

export class MotoConReservaError extends Error {
  constructor() {
    super('La moto ya tiene una reserva activa');
    this.name = 'MotoConReservaError';
  }
}

/** Lo que el visitante pidió; el celular va cifrado. Nada de esto existe como ficha aún. */
export interface DatosSolicitudInvitado {
  readonly nombre: string;
  readonly email: string;
  readonly telefonoCifrado: string | null;
  readonly placa: string;
  readonly marca: string;
  readonly modelo: string;
  readonly anio: number | null;
  readonly motor: TipoMotor | null;
  readonly cilindraje: number | null;
  readonly kmActual: number;
  readonly paqueteId: string | null;
  readonly motivo: string | null;
  readonly inicio: string;
  readonly origen: OrigenReserva;
}

/** Solicitudes de reserva sin cuenta que esperan que el dueño del correo las confirme. */
export interface SolicitudesInvitado {
  /** Solicitudes de ese correo creadas desde ese instante, usadas o no. */
  contarDesde(email: string, desde: Date): Promise<number>;
  crear(solicitud: {
    email: string;
    hashToken: string;
    datos: DatosSolicitudInvitado;
    creadaEn: Date;
    expiraEn: Date;
  }): Promise<void>;
  /** La marca como usada y devuelve sus datos; null si no existe, venció o ya se usó. */
  reclamar(hashToken: string, ahora: Date): Promise<DatosSolicitudInvitado | null>;
  /** Borra las solicitudes que vencieron antes de ese instante. */
  purgar(antes: Date): Promise<void>;
}
export const SOLICITUDES_INVITADO = Symbol('SolicitudesInvitado');

/** Correos de la reserva sin cuenta: plantilla fija, sin texto escrito por el visitante. */
export interface AvisoReservaInvitado {
  pedirConfirmacion(datos: { email: string; inicio: Date; token: string }): Promise<void>;
  enviarSeguimiento(datos: { email: string; inicio: Date; token: string }): Promise<void>;
}
export const AVISO_RESERVA_INVITADO = Symbol('AvisoReservaInvitado');

export const RESERVA_REPOSITORIO = Symbol('ReservaRepositorio');
export const DATOS_AGENDA = Symbol('DatosAgenda');
