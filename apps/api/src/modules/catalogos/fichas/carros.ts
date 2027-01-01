import type { FichaTecnica } from '@tallerlab/contracts';

type Texto = readonly [grupo: string, nombre: string, valor: string, nota?: string];

export interface CarroFicticio {
  readonly marca: string;
  readonly modelo: string;
  /** Como lo escribe el taller: con esto se encuentra la ficha. */
  readonly variantes: readonly string[];
  readonly aplica: NonNullable<FichaTecnica['aplica']>;
  readonly datos: readonly Texto[];
  readonly torques: readonly (readonly [pieza: string, valor: string])[];
  readonly revisiones: readonly (readonly [tarea: string, km: readonly number[]])[];
}

const cada = (paso: number, hasta: number): number[] =>
  Array.from({ length: Math.floor(hasta / paso) }, (_, i) => (i + 1) * paso);

const aceite = (cantidad: string, viscosidad: string, intervalo: string): Texto[] => [
  ['Aceite de motor', 'Capacidad en cambio', cantidad, 'Con filtro'],
  ['Aceite de motor', 'Viscosidad', viscosidad],
  ['Aceite de motor', 'Cada cuánto', intervalo],
];
const llantas = (medida: string, presion: string): Texto[] => [
  ['Llantas', 'Medida', medida],
  ['Llantas', 'Presión delantera', presion],
  ['Llantas', 'Presión trasera', presion],
];
const COMUNES: readonly Texto[] = [
  ['Frenos', 'Líquido de frenos', 'DOT 4'],
  ['Bujía', 'Luz', '0,8 mm'],
];
const TORQUES = [
  ['Tuercas de rueda', '110 N·m'],
  ['Tapón de drenaje de aceite', '35 N·m'],
] as const;

/** La tabla no trae el aceite: el manual lo da aparte, en "Cada cuánto". */
const planCada = (paso: number): CarroFicticio['revisiones'] => [
  ['Filtro de aire: cambiar', cada(paso * 3, paso * 8)],
  ['Filtro de aire acondicionado: cambiar', cada(paso, paso * 8)],
  ['Líquido de frenos: cambiar', cada(paso * 2, paso * 8)],
  ['Frenos: inspeccionar', cada(paso, paso * 8)],
  ['Batería: inspeccionar', cada(paso, paso * 8)],
  ['Suspensión y dirección: inspeccionar', cada(paso, paso * 8)],
  ['Bujías: cambiar', [40000]],
];

/**
 * Carros inventados para la clase. Un mismo nombre tiene varios motores y generaciones a
 * propósito: con los datos del vehículo se escoge una ficha, varias o ninguna.
 */
export const CARROS_FICTICIOS: readonly CarroFicticio[] = [
  {
    marca: 'Kora',
    modelo: 'Pica 1.0',
    variantes: ['Pica'],
    aplica: { desdeAnio: 2018, desdeCc: 990, hastaCc: 1000 },
    datos: [
      ...aceite('3,0 L', 'SAE 5W-30', '10.000 km o 12 meses'),
      ...llantas('165/65R14', '33 PSI'),
      ...COMUNES,
    ],
    torques: TORQUES,
    revisiones: planCada(15000),
  },
  {
    marca: 'Kora',
    modelo: 'Pica 1.2',
    variantes: ['Pica'],
    aplica: { desdeAnio: 2018, desdeCc: 1240, hastaCc: 1250 },
    datos: [
      ...aceite('3,5 L', 'SAE 5W-30', '10.000 km o 12 meses'),
      ...llantas('175/65R14', '33 PSI'),
      ...COMUNES,
    ],
    torques: TORQUES,
    revisiones: planCada(15000),
  },
  {
    marca: 'Kora',
    modelo: 'Pica 1.25 (2012-2017)',
    variantes: ['Pica'],
    aplica: { desdeAnio: 2012, hastaAnio: 2017, desdeCc: 1240, hastaCc: 1250 },
    datos: [
      ...aceite('3,3 L', 'SAE 5W-20', '15.000 km o 12 meses'),
      ...llantas('165/60R14', '32 PSI'),
      ...COMUNES,
    ],
    torques: TORQUES,
    revisiones: planCada(15000),
  },
  {
    marca: 'Cordillera',
    modelo: 'Onice 1.0 Turbo',
    variantes: ['Onice'],
    aplica: { desdeAnio: 2020, desdeCc: 990, hastaCc: 1000 },
    datos: [
      ...aceite('4,0 L', 'SAE 5W-30 o SAE 0W-20', '10.000 km o 12 meses'),
      ...llantas('195/65R15', '35 PSI'),
      ...COMUNES,
    ],
    torques: TORQUES,
    revisiones: planCada(10000),
  },
  {
    marca: 'Cordillera',
    modelo: 'Onice 1.4',
    variantes: ['Onice'],
    aplica: { desdeAnio: 2013, hastaAnio: 2019, desdeCc: 1380, hastaCc: 1400 },
    datos: [
      ...aceite('3,8 L', 'SAE 5W-30', '10.000 km o 12 meses'),
      ...llantas('185/65R15', '32 PSI'),
      ...COMUNES,
    ],
    torques: TORQUES,
    revisiones: [
      ...planCada(10000),
      ['Correa de repartición: cambiar', [60000]],
      ['Correa de accesorios: cambiar', [60000]],
    ],
  },
  {
    marca: 'Hidalga',
    modelo: 'Tunal 2.4 (2010-2015)',
    variantes: ['Tunal'],
    aplica: { desdeAnio: 2010, hastaAnio: 2015, desdeCc: 2350, hastaCc: 2400 },
    datos: [
      ...aceite('4,6 L', 'SAE 5W-30', '15.000 km o 12 meses'),
      ...llantas('225/60R17', '33 PSI'),
      ...COMUNES,
    ],
    torques: TORQUES,
    revisiones: planCada(15000),
  },
  {
    marca: 'Hidalga',
    modelo: 'Tunal 2.0 (2010-2015)',
    variantes: ['Tunal'],
    aplica: {
      desdeAnio: 2010,
      hastaAnio: 2015,
      desdeCc: 1990,
      hastaCc: 2000,
      motor: 'GASOLINA',
    },
    datos: [
      ...aceite('4,1 L', 'SAE 5W-20', '15.000 km o 12 meses'),
      ...llantas('215/70R16', '33 PSI'),
      ...COMUNES,
    ],
    torques: TORQUES,
    revisiones: planCada(15000),
  },
  {
    marca: 'Hidalga',
    modelo: 'Tunal 2.0 diésel (2010-2015)',
    variantes: ['Tunal'],
    aplica: { desdeAnio: 2010, hastaAnio: 2015, desdeCc: 1990, hastaCc: 2000, motor: 'DIESEL' },
    datos: [
      ...aceite('8,0 L', 'SAE 5W-30', '10.000 km o 12 meses'),
      ...llantas('215/70R16', '33 PSI'),
      ['Frenos', 'Líquido de frenos', 'DOT 4'],
    ],
    torques: TORQUES,
    revisiones: planCada(10000),
  },
  {
    marca: 'Mareva',
    modelo: '2 1.5',
    variantes: ['2', 'Mareva 2'],
    aplica: { desdeAnio: 2015, desdeCc: 1490, hastaCc: 1500 },
    datos: [
      ...aceite('4,2 L', 'SAE 0W-20', '5.000 km o 6 meses'),
      ...llantas('185/65R15', '36 PSI'),
      ...COMUNES,
    ],
    torques: TORQUES,
    revisiones: planCada(10000),
  },
  {
    marca: 'Valderrama',
    modelo: 'Gola 1.6 (2013-2018)',
    variantes: ['Gola'],
    aplica: { desdeAnio: 2013, hastaAnio: 2018, desdeCc: 1590, hastaCc: 1600 },
    datos: [
      ['Aceite de motor', 'Capacidad en cambio', '3,6 L', 'Con filtro'],
      ['Aceite de motor', 'Norma', 'VLD 508 88'],
      ['Aceite de motor', 'Para reponer en emergencia', 'SAE 5W-40, máximo 0,5 L'],
      ...COMUNES,
    ],
    torques: TORQUES,
    revisiones: [],
  },
];
