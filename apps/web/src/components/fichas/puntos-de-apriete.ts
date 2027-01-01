import type { FichaTecnica } from '@tallerlab/contracts';
import type { PUNTOS_MOTO } from './moto-3d';
import { esDeCorrea, sinTildes } from './vista';

type Torque = FichaTecnica['torques'][number];
export type Punto = keyof typeof PUNTOS_MOTO;

export interface TorquesDePunto {
  readonly punto: Punto;
  readonly torques: readonly Torque[];
}

/** Cómo nombran los manuales cada pieza que se puede señalar, y con qué se confunde. */
const PATRONES: readonly { punto: Punto; es: RegExp; noEs?: RegExp }[] = [
  { punto: 'bujia', es: /^bujias?\b/ },
  { punto: 'culata', es: /culata/, noEs: /tapa|cubierta|exosto|mofle|base/ },
  { punto: 'ejeDelantero', es: /\beje\b.*delanter/, noEs: /pinza|prisionero/ },
  {
    punto: 'volante',
    es: /volante|magneto|rotor/,
    noEs: /tapa|tapon|carcasa|bobina|estator|disco/,
  },
  { punto: 'drenaje', es: /dren/, noEs: /transmision|refrigerante|freno|mordaza/ },
  { punto: 'corona', es: /\bcorona\b|catalina/, noEs: /clutch|embrague|esparrago/ },
  { punto: 'ejeTrasero', es: /\beje\b.*(traser|posterior)/ },
];

/** Motos de cilindro acostado cuya ficha no lo dice. */
const DE_CILINDRO_ACOSTADO: ReadonlySet<string> = new Set([
  'MXT Especial 110',
  'MXT 115 Comodo',
  'Nativa Onda 110',
  'Lumbre Mejor 125',
]);

/** Con un solo punto el dibujo ocupa más de lo que ayuda. */
const PUNTOS_MINIMOS = 2;

/** El dibujo lleva el cilindro parado: en las demás señalaría la bujía donde no está. */
function sirveElDibujo(ficha: FichaTecnica): boolean {
  const acostado =
    DE_CILINDRO_ACOSTADO.has(`${ficha.marca} ${ficha.modelo}`) ||
    ficha.datos.some((d) => d.nombre === 'Tipo de motor' && /horizontal/i.test(d.valor));
  return !acostado && !esDeCorrea(ficha);
}

/** Los torques que se pueden señalar en la moto, agrupados por punto. Vacío si no conviene. */
export function torquesEnLaMoto(ficha: FichaTecnica): readonly TorquesDePunto[] {
  if (!sirveElDibujo(ficha)) return [];
  const puntos = PATRONES.map(({ punto, es, noEs }) => ({
    punto,
    torques: ficha.torques.filter((t) => {
      const pieza = sinTildes(t.pieza);
      return es.test(pieza) && !noEs?.test(pieza);
    }),
  })).filter((p) => p.torques.length > 0);
  return puntos.length >= PUNTOS_MINIMOS ? puntos : [];
}

/**
 * La holgura que se puede dibujar en la mitad del tramo de abajo. QRM la mide en otro sitio
 * (5 a 7 mm), y sobre este dibujo dejaría la cadena demasiado tensa.
 */
export function holguraDeCadena(ficha: FichaTecnica): FichaTecnica['datos'][number] | undefined {
  if (ficha.marca === 'QRM') return undefined;
  return ficha.datos.find((d) => /^holgura.*cadena/.test(sinTildes(d.nombre)));
}
