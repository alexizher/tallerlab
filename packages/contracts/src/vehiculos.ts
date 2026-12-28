import { z } from 'zod';

export const tipoVehiculo = z.enum(['MOTO', 'CARRO']);
export type TipoVehiculo = z.infer<typeof tipoVehiculo>;

/** Qué vehículos recibe un taller. */
export const vehiculosAtendidos = z.enum(['MOTOS', 'CARROS', 'AMBOS']);
export type VehiculosAtendidos = z.infer<typeof vehiculosAtendidos>;

export const NOMBRE_VEHICULOS: Readonly<Record<VehiculosAtendidos, string>> = {
  MOTOS: 'Motos',
  CARROS: 'Carros',
  AMBOS: 'Motos y carros',
};

/**
 * Placas colombianas. La de moto tiene tres letras, dos números y una letra (ABC12D); las
 * motos viejas la conservan sin la letra final (ABC12). La de carro, tres letras y tres
 * números (ABC123). Los formatos no se cruzan: la placa dice de qué tipo es el vehículo.
 */
const PLACAS: Readonly<Record<TipoVehiculo, RegExp>> = {
  MOTO: /^[A-Z]{3}\d{2}[A-Z]?$/,
  CARRO: /^[A-Z]{3}\d{3}$/,
};

export const MENSAJE_PLACA = 'Placa inválida. Formato: ABC123 para carro; ABC12D o ABC12 para moto';

export const normalizarPlaca = (placa: string): string => placa.toUpperCase().replace(/[\s-]/g, '');

/** Null si no es una placa colombiana de moto o carro. */
export function tipoDeVehiculo(placa: string): TipoVehiculo | null {
  const valor = normalizarPlaca(placa);
  return tipoVehiculo.options.find((tipo) => PLACAS[tipo].test(valor)) ?? null;
}

export function atiende(vehiculos: VehiculosAtendidos, tipo: TipoVehiculo): boolean {
  return vehiculos === 'AMBOS' || vehiculos === (tipo === 'MOTO' ? 'MOTOS' : 'CARROS');
}

/** El único tipo que recibe el taller, o null si recibe los dos. */
export function tipoUnico(vehiculos: VehiculosAtendidos): TipoVehiculo | null {
  if (vehiculos === 'AMBOS') return null;
  return vehiculos === 'MOTOS' ? 'MOTO' : 'CARRO';
}

export function ejemploPlaca(vehiculos: VehiculosAtendidos): string {
  return { MOTOS: 'ABC12D', CARROS: 'ABC123', AMBOS: 'ABC123 o ABC12D' }[vehiculos];
}

/** Límites en cc, para atajar errores al escribir. */
export const RANGO_CILINDRAJE: Readonly<
  Record<TipoVehiculo, { readonly min: number; readonly max: number }>
> = {
  MOTO: { min: 50, max: 2500 },
  CARRO: { min: 600, max: 10_000 },
};

export const MENSAJE_CILINDRAJE =
  'El cilindraje debe estar entre 50 y 2500 cc para motos, y entre 600 y 10000 cc para carros. Un eléctrico no lleva cilindraje';

export function cilindrajeValido(tipo: TipoVehiculo, cc: number): boolean {
  const { min, max } = RANGO_CILINDRAJE[tipo];
  return cc >= min && cc <= max;
}

export const tipoMotor = z.enum(['GASOLINA', 'DIESEL', 'HIBRIDO', 'ELECTRICO']);
export type TipoMotor = z.infer<typeof tipoMotor>;

export const NOMBRE_MOTOR: Readonly<Record<TipoMotor, string>> = {
  GASOLINA: 'Gasolina',
  DIESEL: 'Diésel',
  HIBRIDO: 'Híbrido',
  ELECTRICO: 'Eléctrico',
};

export interface Motorizacion {
  /** Null: se registró sin ese dato. */
  readonly motor: TipoMotor | null;
  /** Null solo en un eléctrico. */
  readonly cilindraje: number | null;
}

/** Un eléctrico no tiene cilindraje; los demás lo llevan, dentro del rango de su tipo. */
export function motorizacionValida(tipo: TipoVehiculo, m: Motorizacion): boolean {
  if (m.motor === 'ELECTRICO') return m.cilindraje === null;
  return m.cilindraje !== null && cilindrajeValido(tipo, m.cilindraje);
}

/** Para mostrar: "155 cc", "1798 cc, híbrido" o "eléctrico". */
export function describirMotor({ motor, cilindraje }: Motorizacion): string {
  const nombre = motor && motor !== 'GASOLINA' ? NOMBRE_MOTOR[motor].toLowerCase() : null;
  return [cilindraje === null ? null : `${cilindraje} cc`, nombre].filter(Boolean).join(', ');
}
