import type { TipoMotor } from '@tallerlab/contracts';
import type { Result } from './result.js';
import type { UsuarioAutenticado } from './usuario-autenticado.js';

export interface EntradaAltaInvitado {
  readonly tallerId: string;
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
}

export interface InvitadoRegistrado {
  /** El cliente con sesión que haría la misma reserva: lo que piden los casos de uso. */
  readonly actor: UsuarioAutenticado;
  readonly motoId: string;
  /** La moto se creó en esta petición. Si ya existía, su enlace no se muestra en pantalla. */
  readonly motoNueva: boolean;
  /** Token del enlace público de la moto (`/m/<token>`). */
  readonly token: string;
}

export type ErrorAltaInvitado =
  | 'ANIO_INVALIDO'
  | 'CILINDRAJE_INVALIDO'
  | 'KM_INVALIDO'
  | 'PLACA_INVALIDA'
  | 'PLACA_DUPLICADA'
  | 'TIPO_NO_ATENDIDO'
  | 'CORREO_NO_DISPONIBLE'
  | 'CLIENTE_NO_EXISTE'
  | 'PROHIBIDO';

/**
 * Clientes deja listos a la ficha, a la moto y a su enlace para reservar sin cuenta; agenda
 * hace la reserva. Los módulos solo se hablan por este puerto, no por sus casos de uso.
 */
export interface AltaInvitado {
  ejecutar(entrada: EntradaAltaInvitado): Promise<Result<InvitadoRegistrado, ErrorAltaInvitado>>;
}
export const ALTA_INVITADO = Symbol('AltaInvitado');
