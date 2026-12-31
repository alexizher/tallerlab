import type { FichaTecnica } from '@tallerlab/contracts';

type Texto = readonly [nombre: string, valor: string, nota?: string];

export interface ModeloFicticio {
  readonly marca: string;
  readonly modelo: string;
  readonly variantes?: readonly string[];
  readonly cilindraje: number;
  readonly refrigeracion: 'aire' | 'líquido';
  readonly aceite: { readonly cantidad: string; readonly viscosidades: readonly string[] };
  readonly bujia: string;
  readonly liquidoFrenos?: string;
  /** Una medida por versión del modelo. */
  readonly llantas: { readonly delantera: readonly string[]; readonly trasera: string };
  readonly transmision?: readonly Texto[];
  /** Tabla de revisiones: cada trabajo con las columnas en que se hace. */
  readonly revisiones?: readonly (readonly [tarea: string, km: readonly number[], nota?: string])[];
  /** Manual sin tabla: cada trabajo con su intervalo. */
  readonly intervalos?: readonly (readonly [tarea: string, cadaKm: number])[];
  readonly kit?: Omit<
    NonNullable<FichaTecnica['kitArrastre']>,
    'fuente' | 'referenciasReforzada' | 'corregidoPorTaller'
  >;
}

const KIT_QTR = { paso: '520', eslabones: null, pinon: 13, corona: 42 };
const LLANTAS_CALLE = { delantera: ['80/100-17'], trasera: '100/90-17' };
const LLANTAS_TRAIL = { delantera: ['80/90-21'], trasera: '110/80-18' };
export const TORQUES_POR_DEFECTO: readonly Texto[] = [
  ['Bujía', '13 N·m'],
  ['Tornillo de drenaje de aceite', '20 N·m'],
  ['Tuerca eje delantero', '60 N·m'],
  ['Tuerca eje trasero', '80 N·m'],
];
const CADENA: readonly Texto[] = [['Holgura de la cadena', '25 - 35 mm']];
const INTERVALOS = [
  ['Aceite de motor: cambiar', 3000],
  ['Pastillas de freno: verificar', 6000],
  ['Bujía: cambiar', 12000],
  ['Filtro de aire: cambiar', 12000],
] as const;

/** 500 km y después cada 2.500 hasta 30.000: la tabla más larga de las fichas. */
const COLUMNAS_QTR = [500, ...Array.from({ length: 12 }, (_, i) => 2500 * (i + 1))];
const cadaTantas = (paso: number) => COLUMNAS_QTR.filter((km) => km % paso === 0);
const REVISIONES_QTR = [
  ['Aceite de motor: cambiar', COLUMNAS_QTR],
  ['Bujía: cambiar', cadaTantas(12500)],
  ['Filtro de aire: cambiar', cadaTantas(5000)],
  ['Suspensión delantera: verificar, ajustar', cadaTantas(5000)],
  ['Cadena: limpiar, lubricar y ajustar', COLUMNAS_QTR],
] as const;

const cuatroRevisiones = [1000, 4000, 8000, 12000] as const;

/**
 * Modelos inventados para la clase. Marcas, referencias, medidas y torques son ficticios: no
 * sirven para reparar un vehículo real.
 */
export const MODELOS_FICTICIOS: readonly ModeloFicticio[] = [
  {
    marca: 'MXT',
    modelo: 'QTR 125',
    cilindraje: 125,
    refrigeracion: 'aire',
    aceite: { cantidad: '1,0 L', viscosidades: ['20W50'] },
    bujia: 'CHISPAX D8-DEMO',
    llantas: LLANTAS_TRAIL,
    transmision: CADENA,
    revisiones: REVISIONES_QTR,
    kit: KIT_QTR,
  },
  {
    marca: 'MXT',
    modelo: 'QTR 150',
    cilindraje: 150,
    refrigeracion: 'aire',
    aceite: { cantidad: '1,1 L', viscosidades: ['20W50'] },
    bujia: 'CHISPAX D8-DEMO',
    llantas: LLANTAS_TRAIL,
    transmision: CADENA,
    revisiones: REVISIONES_QTR,
    kit: KIT_QTR,
  },
  {
    marca: 'MXT',
    modelo: 'BRS 125',
    cilindraje: 125,
    refrigeracion: 'aire',
    aceite: { cantidad: '950 ml', viscosidades: ['20W50'] },
    bujia: 'CHISPAX D7-DEMO',
    llantas: LLANTAS_CALLE,
    intervalos: INTERVALOS,
  },
  {
    marca: 'MXT',
    modelo: 'Brinco 50',
    cilindraje: 50,
    refrigeracion: 'aire',
    aceite: { cantidad: '0,8 L', viscosidades: ['10W40'] },
    bujia: 'IGNIS B5-DEMO',
    llantas: { delantera: ['90/90-12'], trasera: '100/90-12' },
    transmision: [['Tipo', 'Correa CVT']],
    revisiones: [
      ['Aceite de motor: reemplazar', [300]],
      ['Aceite de motor: reemplazar, cada 1000 km', [1000]],
      ['Aceite de transmisión: reemplazar, cada 5000 km', [5000]],
      ['Filtro de aire: limpiar', [3000, 6000]],
      ['Filtro de aire: reemplazar', [12000]],
      ['Frenos: verificar', [300, 1000, 3000, 6000, 12000]],
    ],
  },
  {
    marca: 'Rodar',
    modelo: 'Centella NS 160',
    cilindraje: 160,
    refrigeracion: 'aire',
    aceite: { cantidad: '1,2 L', viscosidades: ['20W50'] },
    bujia: 'Voltara C1-DEMO',
    llantas: LLANTAS_CALLE,
    intervalos: INTERVALOS,
  },
  {
    marca: 'Rodar',
    modelo: 'Centella NS 160 FI',
    cilindraje: 160,
    refrigeracion: 'aire',
    aceite: { cantidad: '1,2 L', viscosidades: ['20W50'] },
    bujia: 'Voltara C1-DEMO',
    llantas: LLANTAS_CALLE,
    intervalos: [
      ['Aceite de motor: cambiar a los 500 km y luego cada 5.000 km', 5000],
      ['Bujía: cambiar cuando la distancia entre electrodos pase de 0,9 mm', 10000],
    ],
  },
  {
    marca: 'Rodar',
    modelo: 'Centella NS 200',
    cilindraje: 200,
    refrigeracion: 'líquido',
    aceite: { cantidad: '1,3 L', viscosidades: ['20W50'] },
    bujia: 'Voltara C2-DEMO',
    llantas: LLANTAS_CALLE,
    transmision: CADENA,
    intervalos: INTERVALOS,
    kit: { paso: '520', eslabones: 110, pinon: 14, corona: 40 },
  },
  {
    marca: 'Rodar',
    modelo: 'Centella NS 200 FI',
    cilindraje: 200,
    refrigeracion: 'líquido',
    aceite: { cantidad: '1,3 L', viscosidades: ['20W50'] },
    bujia: 'Voltara C2-DEMO',
    llantas: LLANTAS_CALLE,
    transmision: CADENA,
    intervalos: INTERVALOS,
    kit: { paso: '520', eslabones: 108, pinon: 14, corona: 40 },
  },
  {
    marca: 'Vento',
    modelo: '300 Travesía',
    variantes: ['300 T'],
    cilindraje: 300,
    refrigeracion: 'líquido',
    aceite: { cantidad: '1,6 L', viscosidades: ['10W40'] },
    bujia: 'CHISPAX L9-DEMO',
    llantas: LLANTAS_TRAIL,
    intervalos: INTERVALOS,
  },
  {
    marca: 'Kuntur',
    modelo: 'KTZ 125',
    variantes: ['KTZ 125E'],
    cilindraje: 125,
    refrigeracion: 'aire',
    aceite: { cantidad: '1,0 L', viscosidades: ['20W50'] },
    bujia: 'CHISPAX C6-DEMO',
    llantas: LLANTAS_TRAIL,
    transmision: CADENA,
    revisiones: [
      ['Aceite de motor: cambiar', [1000, 3000, 6000, 9000, 12000, 15000]],
      ['Bujía: limpiar y ajustar', [3000, 9000, 15000]],
      ['Bujía: cambiar', [6000, 12000]],
      ['Filtro de aire: limpiar', [3000, 9000, 15000]],
      ['Filtro de aire: cambiar', [6000, 12000]],
      ['Frenos: verificar', [1000, 3000, 6000, 9000, 12000, 15000]],
      ['Rodamientos de dirección: lubricar', [12000]],
    ],
    kit: { paso: '428H', eslabones: 124, pinon: 14, corona: 50 },
  },
  {
    marca: 'Kuntur',
    modelo: 'KTZ 250',
    cilindraje: 250,
    refrigeracion: 'aire',
    aceite: { cantidad: '1,4 L', viscosidades: ['10W40', '20W50'] },
    bujia: 'CHISPAX R8-DEMO',
    llantas: LLANTAS_TRAIL,
    transmision: CADENA,
    revisiones: [
      ['Aceite de motor: cambiar', [1000, 5000, 10000, 15000, 20000]],
      ['Bujía: cambiar', [10000, 20000]],
      ['Filtro de aire: cambiar', [10000, 20000]],
      ['Cadena: limpiar, lubricar y ajustar', [1000, 5000, 10000, 15000, 20000]],
    ],
  },
  {
    marca: 'Vicuna',
    modelo: 'MQX 125',
    cilindraje: 125,
    refrigeracion: 'aire',
    aceite: { cantidad: '1,0 L', viscosidades: ['20W50'] },
    bujia: 'CHISPAX D8-DEMO',
    llantas: { delantera: ['90/90-19', '90/90-21'], trasera: '110/90-17' },
    transmision: CADENA,
    revisiones: [
      ['Aceite de motor: cambiar', [1000, 3000, 6000, 9000]],
      ['Bujía: cambiar', [9000]],
      ['Frenos: verificar y ajustar', [1000, 3000, 6000, 9000]],
    ],
    kit: {
      paso: null,
      eslabones: null,
      pinon: null,
      corona: null,
      nota: 'Cambia con la versión: hay que contar los dientes en la moto.',
    },
  },
  {
    marca: 'QRM',
    modelo: 'Duque 200',
    cilindraje: 200,
    refrigeracion: 'líquido',
    aceite: { cantidad: '1,5 L', viscosidades: ['15W50'] },
    bujia: 'Chispal V3-DEMO',
    liquidoFrenos: 'DOT 4 o DOT 5.1',
    llantas: LLANTAS_CALLE,
    transmision: CADENA,
    revisiones: [
      ['Aceite de motor: cambiar', [1000, 7500, 15000]],
      ['Bujía: cambiar', [15000]],
      ['Pastillas de freno: verificar', [1000, 7500, 15000]],
    ],
  },
  {
    marca: 'Nativa',
    modelo: 'Alteza 125',
    cilindraje: 125,
    refrigeracion: 'aire',
    aceite: { cantidad: '0,8 L', viscosidades: ['10W30'] },
    bujia: 'CHISPAX C7-DEMO',
    llantas: { delantera: ['90/90-12'], trasera: '100/90-10' },
    transmision: [['Tipo', 'Correa CVT']],
    revisiones: [
      ['Aceite de motor: cambiar', [1000], 'Después cada 3.000 km'],
      ['Filtro de aire: limpiar', [4000, 8000]],
      ['Filtro de aire: cambiar', [12000]],
      ['Correa: verificar', [8000]],
      ['Frenos: verificar', cuatroRevisiones],
    ],
  },
  {
    marca: 'Nativa',
    modelo: 'NB190R',
    cilindraje: 184,
    refrigeracion: 'aire',
    aceite: { cantidad: '1,0 L', viscosidades: ['10W30'] },
    bujia: 'CHISPAX C8-DEMO',
    llantas: { delantera: ['110/70-17'], trasera: '140/70-17' },
    transmision: CADENA,
    revisiones: [
      ['Bujía: cambiar', [8000]],
      ['Aceite de motor: cambiar', cuatroRevisiones],
      ['Filtro de aire: cambiar', [12000]],
      ['Frenos: verificar', cuatroRevisiones],
    ],
    kit: { paso: '520', eslabones: 112, pinon: 15, corona: 43 },
  },
  {
    marca: 'Nativa',
    modelo: 'NRE 300',
    cilindraje: 291,
    refrigeracion: 'aire',
    aceite: { cantidad: '1,4 L', viscosidades: ['10W30'] },
    bujia: 'CHISPAX L8-DEMO',
    llantas: LLANTAS_TRAIL,
    transmision: CADENA,
    revisiones: [
      ['Aceite de motor: cambiar', [1000, 6000, 12000, 18000, 24000]],
      ['Filtro de aceite: cambiar', [1000, 24000]],
      ['Frenos: verificar', [6000, 12000, 18000, 24000]],
    ],
  },
];
