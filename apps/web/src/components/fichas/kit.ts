import type { KitArrastre } from '@tallerlab/contracts';

/** Palabras con que el cliente o el mecánico piden el cambio del kit. */
const MENCIONA_KIT =
  /kit\s+de\s+arrastre|arrastre|cadena|pi[ñn][oó]n|corona|sprocket|cambio\s+de\s+kit/i;

export function mencionaKit(texto: string): boolean {
  return MENCIONA_KIT.test(texto);
}

export interface CambioRelacion {
  readonly titulo: string;
  readonly pinon: number;
  readonly corona: number;
  /** Positivo: más velocidad por vuelta del motor; negativo: más fuerza. */
  readonly velocidadPct: number;
  readonly aviso: string;
}

const relacion = (pinon: number, corona: number) => corona / pinon;

function avisoCadena(dientesDeMas: number): string {
  if (Math.abs(dientesDeMas) <= 1) return 'La misma cadena sirve; ajusta el tensor.';
  const eslabones = Math.ceil(Math.abs(dientesDeMas) / 2);
  const sentido = dientesDeMas > 0 ? 'más' : 'menos';
  return `Cambian ${Math.abs(dientesDeMas)} dientes en total: la cadena puede necesitar ${eslabones} ${eslabones === 1 ? 'eslabón' : 'eslabones'} ${sentido}. Verifícalo con el tensor.`;
}

function cambio(
  titulo: string,
  original: { pinon: number; corona: number },
  pinon: number,
  corona: number,
): CambioRelacion {
  const velocidadPct =
    (relacion(original.pinon, original.corona) / relacion(pinon, corona) - 1) * 100;
  return {
    titulo,
    pinon,
    corona,
    velocidadPct: Math.round(velocidadPct * 10) / 10,
    aviso: avisoCadena(pinon - original.pinon + (corona - original.corona)),
  };
}

/** Las relaciones que se suelen pedir en el taller, calculadas con los dientes de la moto. */
export function cambiosDeRelacion(kit: KitArrastre): CambioRelacion[] {
  const { pinon, corona } = kit;
  if (pinon === null || corona === null) return [];
  const original = { pinon, corona };
  return [
    cambio(`Más velocidad: piñón de ${pinon + 1}`, original, pinon + 1, corona),
    cambio(`Más velocidad: corona de ${corona - 2}`, original, pinon, corona - 2),
    cambio(`Más fuerza: piñón de ${pinon - 1}`, original, pinon - 1, corona),
  ];
}

/** Cadenas reforzadas del mismo paso: no cambian piñón, corona ni eslabones. */
export function cadenasReforzadas(paso: string | null): string[] {
  switch (paso?.toUpperCase()) {
    case '428':
      return ['428H reforzada (eslabón más grueso)', '428 con O-ring (sellada)'];
    case '428H':
      return ['428H con O-ring (sellada)'];
    case '520':
    case '520H':
      return ['520 con O-ring o X-ring (sellada)'];
    default:
      return [];
  }
}

/** "Cadena 428H x 102 · piñón 15 · corona 38", saltando lo que no se sabe. */
export function textoKit(kit: KitArrastre): string {
  const cadena = kit.paso
    ? `Cadena ${kit.paso}${kit.eslabones ? ` x ${kit.eslabones}` : ''}`
    : kit.eslabones
      ? `Cadena de ${kit.eslabones} eslabones`
      : null;
  return [cadena, kit.pinon && `piñón ${kit.pinon}`, kit.corona && `corona ${kit.corona}`]
    .filter(Boolean)
    .join(' · ');
}
