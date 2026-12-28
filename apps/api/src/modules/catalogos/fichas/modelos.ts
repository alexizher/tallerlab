interface ModeloFicticio {
  readonly marca: string;
  readonly modelo: string;
  readonly variantes?: readonly string[];
  readonly cilindraje: number;
  readonly aceiteMl: number;
  readonly refrigeracion: 'aire' | 'líquido';
  readonly kit?: { paso: string; eslabones: number | null; pinon: number; corona: number };
}

const KIT_QTR = { paso: '520', eslabones: null, pinon: 13, corona: 42 };

/**
 * Modelos inventados para la clase. Marcas, medidas y torques son ficticios: no sirven para
 * reparar un vehículo real.
 */
export const MODELOS_FICTICIOS: readonly ModeloFicticio[] = [
  {
    marca: 'MXT',
    modelo: 'QTR 125',
    cilindraje: 125,
    aceiteMl: 1000,
    refrigeracion: 'aire',
    kit: KIT_QTR,
  },
  {
    marca: 'MXT',
    modelo: 'QTR 150',
    cilindraje: 150,
    aceiteMl: 1050,
    refrigeracion: 'aire',
    kit: KIT_QTR,
  },
  { marca: 'MXT', modelo: 'BRS 125', cilindraje: 125, aceiteMl: 950, refrigeracion: 'aire' },
  {
    marca: 'Rodar',
    modelo: 'Centella NS 160',
    cilindraje: 160,
    aceiteMl: 1200,
    refrigeracion: 'aire',
  },
  {
    marca: 'Rodar',
    modelo: 'Centella NS 160 FI',
    cilindraje: 160,
    aceiteMl: 1200,
    refrigeracion: 'aire',
  },
  {
    marca: 'Rodar',
    modelo: 'Centella NS 200',
    cilindraje: 200,
    aceiteMl: 1300,
    refrigeracion: 'líquido',
    kit: { paso: '520', eslabones: 110, pinon: 14, corona: 40 },
  },
  {
    marca: 'Rodar',
    modelo: 'Centella NS 200 FI',
    cilindraje: 200,
    aceiteMl: 1300,
    refrigeracion: 'líquido',
    kit: { paso: '520', eslabones: 108, pinon: 14, corona: 40 },
  },
  {
    marca: 'Vento',
    modelo: '300 Travesía',
    variantes: ['300 T'],
    cilindraje: 300,
    aceiteMl: 1600,
    refrigeracion: 'líquido',
  },
];
