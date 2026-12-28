import {
  type Motorizacion,
  motorizacionValida,
  type TipoMotor,
  type TipoVehiculo,
} from '@tallerlab/contracts';
import { Result } from '../../../shared/domain/index.js';

export const ANIO_MINIMO = 1950;

export type ErrorDatosMoto = 'ANIO_INVALIDO' | 'CILINDRAJE_INVALIDO' | 'KM_INVALIDO';

export interface DatosMoto {
  readonly marca: string;
  readonly modelo: string;
  readonly anio: number | null;
  /** Null: no se sabe. Ausente al crear: igual que null. */
  readonly motor?: TipoMotor | null | undefined;
  /** Null en un eléctrico. */
  readonly cilindraje: number | null;
  readonly kmActual: number;
  /** Null: no se sabe. Ausente al crear: igual que null. */
  readonly kmDiario?: number | null | undefined;
  /** AAAA-MM-DD. */
  readonly venceSoat?: string | null | undefined;
  readonly venceTecnomecanica?: string | null | undefined;
}

/** Cambios parciales tal como llegan de la API (un campo ausente puede venir como undefined). */
export type CambiosMoto = { readonly [K in keyof DatosMoto]?: DatosMoto[K] | undefined };

/** Reglas de los datos de un vehículo; el cilindraje depende de su tipo. El año admite el modelo del año siguiente. */
export function validarDatosMoto(
  datos: CambiosMoto,
  ahora: Date,
  tipo: TipoVehiculo,
): Result<void, ErrorDatosMoto> {
  const anioMaximo = ahora.getFullYear() + 1;
  if (
    datos.anio !== undefined &&
    datos.anio !== null &&
    (datos.anio < ANIO_MINIMO || datos.anio > anioMaximo)
  ) {
    return Result.fail('ANIO_INVALIDO');
  }
  const { motor, cilindraje } = datos;
  if (motor !== undefined || cilindraje !== undefined) {
    const motorizacion = { motor: motor ?? null, cilindraje: cilindraje ?? null };
    if (!motorizacionValida(tipo, motorizacion)) return Result.fail('CILINDRAJE_INVALIDO');
  }
  if (datos.kmActual !== undefined && datos.kmActual < 0) return Result.fail('KM_INVALIDO');
  return Result.ok(undefined);
}

/** Motor y cilindraje van juntos: si cambia uno, el otro se completa con lo registrado. */
export function completarMotor(cambios: CambiosMoto, actual: CambiosMoto): CambiosMoto {
  if (cambios.motor === undefined && cambios.cilindraje === undefined) return cambios;
  const { motor = actual.motor ?? null, cilindraje = actual.cilindraje ?? null } = cambios;
  const motorizacion: Motorizacion = { motor, cilindraje };
  return { ...cambios, ...motorizacion };
}

/** El odómetro no retrocede: un km menor al registrado es un error de digitación. */
export function kmPermitido(kmRegistrado: number, kmNuevo: number): boolean {
  return kmNuevo >= kmRegistrado;
}

/** Quita los campos sin valor para guardar solo lo que cambió. */
export function soloDefinidos(cambios: CambiosMoto): Partial<DatosMoto> {
  return Object.fromEntries(
    Object.entries(cambios).filter(([, valor]) => valor !== undefined),
  ) as Partial<DatosMoto>;
}
