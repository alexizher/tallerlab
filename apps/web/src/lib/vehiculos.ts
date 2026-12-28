import {
  type Motorizacion,
  RANGO_CILINDRAJE,
  type ResumenOrden,
  tipoDeVehiculo,
  type TipoMotor,
  tipoMotor,
  tipoUnico,
  type TipoVehiculo,
  type VehiculosAtendidos,
} from '@tallerlab/contracts';

const PUNTOS: Readonly<Record<TipoVehiculo, readonly string[]>> = {
  MOTO: [
    'Carenaje y plásticos',
    'Tanque',
    'Sillín',
    'Espejos',
    'Luces y direccionales',
    'Tablero',
    'Llantas',
  ],
  CARRO: [
    'Carrocería y pintura',
    'Vidrios y parabrisas',
    'Espejos',
    'Luces y direccionales',
    'Tablero y testigos',
    'Tapicería',
    'Llantas y rines',
    'Llanta de repuesto y herramienta',
  ],
};

/** Lo que recepción revisa al recibir el vehículo de esa placa. */
export function puntosDeRecepcion(placa: string): readonly string[] {
  return PUNTOS[tipoDeVehiculo(placa) ?? 'MOTO'];
}

/** El tipo que dice la placa o, mientras se escribe, el único que atiende el taller. */
export function tipoProbable(placa: string, vehiculos: VehiculosAtendidos): TipoVehiculo | null {
  return tipoDeVehiculo(placa) ?? tipoUnico(vehiculos);
}

export function rangoCilindraje(tipo: TipoVehiculo | null): { min: number; max: number } {
  if (tipo) return RANGO_CILINDRAJE[tipo];
  return { min: RANGO_CILINDRAJE.MOTO.min, max: RANGO_CILINDRAJE.CARRO.max };
}

/** Motor y cilindraje de un formulario, como los espera la API. */
export function datosMotor(f: FormData): Motorizacion {
  const motor = tipoMotor.safeParse(f.get('motor')).data ?? null;
  return { motor, cilindraje: motor === 'ELECTRICO' ? null : Number(f.get('cilindraje')) };
}

/** El motor escogido o, si nadie ha escogido, gasolina para una moto y ninguno para un carro. */
export function motorProbable(
  escogido: TipoMotor | '' | null,
  tipo: TipoVehiculo | null,
): TipoMotor | '' {
  return escogido ?? (tipo === 'CARRO' ? '' : 'GASOLINA');
}

const TANQUE: Readonly<Record<number, string>> = {
  0: 'vacío',
  25: 'en 1/4',
  50: 'en 1/2',
  75: 'en 3/4',
  100: 'lleno',
};

/** Con cuánta gasolina o batería llegó: "tanque en 3/4", "batería en 63 %". */
export function nivelAlLlegar(orden: Pick<ResumenOrden, 'motor' | 'gasolina'>): string {
  if (orden.motor === 'ELECTRICO') return `batería en ${orden.gasolina} %`;
  return `tanque ${TANQUE[orden.gasolina] ?? `en ${orden.gasolina} %`}`;
}
