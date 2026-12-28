import { timingSafeEqual } from 'node:crypto';
import { Result } from '../../../shared/domain/index.js';

export const MAX_INTENTOS_OTP = 5;
export const VIGENCIA_OTP_MS = 10 * 60 * 1000;

export type ErrorOtp = 'CODIGO_INVALIDO' | 'CODIGO_EXPIRADO' | 'CODIGO_BLOQUEADO';

export interface DatosCodigoOtp {
  readonly id: string;
  readonly usuarioId: string;
  readonly hash: string;
  readonly expiraEn: Date;
  readonly intentos: number;
  readonly usadoEn: Date | null;
}

export interface IntentoOtp {
  /** Estado a guardar, también cuando el intento falla. */
  readonly codigo: CodigoOtp;
  readonly resultado: Result<void, ErrorOtp>;
}

/** Código de un solo uso enviado por correo: 10 minutos y 5 intentos. */
export class CodigoOtp {
  private constructor(readonly datos: DatosCodigoOtp) {}

  static desde(datos: DatosCodigoOtp): CodigoOtp {
    return new CodigoOtp(datos);
  }

  static expiracionDesde(ahora: Date): Date {
    return new Date(ahora.getTime() + VIGENCIA_OTP_MS);
  }

  intentar(hashIngresado: string, ahora: Date): IntentoOtp {
    if (this.datos.usadoEn || this.datos.intentos >= MAX_INTENTOS_OTP) {
      return { codigo: this, resultado: Result.fail('CODIGO_BLOQUEADO') };
    }
    if (ahora >= this.datos.expiraEn) {
      return { codigo: this, resultado: Result.fail('CODIGO_EXPIRADO') };
    }
    if (!iguales(hashIngresado, this.datos.hash)) {
      const codigo = new CodigoOtp({ ...this.datos, intentos: this.datos.intentos + 1 });
      return { codigo, resultado: Result.fail('CODIGO_INVALIDO') };
    }
    return {
      codigo: new CodigoOtp({ ...this.datos, usadoEn: ahora }),
      resultado: Result.ok(undefined),
    };
  }
}

function iguales(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
