import type { VehiculosAtendidos } from '@tallerlab/contracts';
import { timingSafeEqual } from 'node:crypto';
import { Result } from '../../../shared/domain/index.js';

export const VIGENCIA_REGISTRO_MS = 30 * 60 * 1000;
/** Intentos por registro: al quinto fallo ese registro queda inservible, los demás no. */
export const MAX_INTENTOS_REGISTRO = 5;
/** Intentos por correo y hora, sumando todos sus registros: un reenvío no los reinicia. */
export const MAX_INTENTOS_POR_CORREO = 10;
/** Registros vigentes a la vez para un mismo correo. */
export const MAX_REGISTROS_VIVOS_POR_CORREO = 3;
/** Registros que una misma IP abre en la ventana, antes de tocar el tope global. */
export const MAX_ENVIOS_POR_IP = 10;
/** Espera entre dos códigos al mismo correo. */
export const ESPERA_REENVIO_MS = 60 * 1000;
/** Ventana en la que se cuentan los envíos y después de la cual se borra un registro. */
export const VENTANA_ENVIOS_MS = 60 * 60 * 1000;
export const MAX_ENVIOS_POR_CORREO = 5;
/** Códigos enviados en la ventana entre todos los correos; protege el remitente. */
export const MAX_ENVIOS_GLOBALES = 300;

export type ErrorCodigoRegistro = 'CODIGO_INVALIDO' | 'CODIGO_EXPIRADO' | 'CODIGO_BLOQUEADO';

export interface DatosRegistroPendiente {
  readonly id: string;
  readonly email: string;
  /** SHA-256 del token que se le entregó a quien inició el registro. */
  readonly hashToken: string;
  readonly slug: string;
  readonly nombreTaller: string;
  readonly nit: string | null;
  readonly vehiculos: VehiculosAtendidos;
  readonly nombreAdmin: string;
  readonly whatsapp: string | null;
  readonly hashPassword: string;
  readonly hashCodigo: string;
  readonly intentos: number;
  readonly expiraEn: Date;
  readonly creadoEn: Date;
  readonly ip: string | null;
}

/** Alta de taller a la espera del código del correo: 30 minutos. */
export class RegistroPendiente {
  private constructor(readonly datos: DatosRegistroPendiente) {}

  static desde(datos: DatosRegistroPendiente): RegistroPendiente {
    return new RegistroPendiente(datos);
  }

  static expiracionDesde(ahora: Date): Date {
    return new Date(ahora.getTime() + VIGENCIA_REGISTRO_MS);
  }

  vencido(ahora: Date): boolean {
    return ahora >= this.datos.expiraEn;
  }

  /** Compara el código ya firmado; los intentos se cuentan aparte, por registro. */
  codigoCorrecto(hashIngresado: string, ahora: Date): Result<void, ErrorCodigoRegistro> {
    if (this.vencido(ahora)) return Result.fail('CODIGO_EXPIRADO');
    return iguales(hashIngresado, this.datos.hashCodigo)
      ? Result.ok(undefined)
      : Result.fail('CODIGO_INVALIDO');
  }
}

function iguales(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
