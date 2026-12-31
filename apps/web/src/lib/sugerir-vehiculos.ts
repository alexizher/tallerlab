import { describirMotor, type ModeloSugerido } from '@tallerlab/contracts';

const MAXIMO = 30;
const MINIMO_LETRAS = 2;

const PALABRA_EXACTA = 3;
const EMPIEZA_IGUAL = 2;
const CONTENIDA = 1;

/** Sin tildes ni mayúsculas, y con las letras que suenan igual escritas igual. */
function simplificar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replaceAll('v', 'b')
    .replaceAll('z', 's');
}

/** Cada palabra sin guiones ni puntos: "ME-5" queda "cx5". */
const palabras = (texto: string): string[] =>
  simplificar(texto)
    .split(/\s+/)
    .map((p) => p.replace(/[^a-z0-9]/g, ''))
    .filter(Boolean);

export const nombreVehiculo = (m: Pick<ModeloSugerido, 'marca' | 'modelo'>): string =>
  `${m.marca} ${m.modelo}`;

/** Motor para la lista: "995 o 1206 cc", "1798 cc, híbrido" o "eléctrico". */
export function motoresDelModelo(m: ModeloSugerido): string {
  if (m.otrosCilindrajes.length === 0) return describirMotor(m);
  const todos = [m.cilindraje, ...m.otrosCilindrajes].sort((a, b) => Number(a) - Number(b));
  return `${todos.slice(0, -1).join(', ')} o ${todos.at(-1)} cc`;
}

/** Suma de lo bien que calza cada palabra; cero si alguna no aparece. */
function parecido(nombre: string, buscadas: readonly string[]): number {
  const propias = palabras(nombre);
  const junto = propias.join('');
  let suma = 0;
  for (const buscada of buscadas) {
    if (propias.includes(buscada)) suma += PALABRA_EXACTA;
    else if (propias.some((p) => p.startsWith(buscada))) suma += EMPIEZA_IGUAL;
    else if (junto.includes(buscada)) suma += CONTENIDA;
    else return 0;
  }
  return suma;
}

/** Vehículos que se parecen a lo escrito: primero los que mejor calzan y, entre esos, los comunes. */
export function sugerirVehiculos(
  catalogo: readonly ModeloSugerido[],
  texto: string,
): ModeloSugerido[] {
  const buscadas = palabras(texto);
  if (buscadas.join('').length < MINIMO_LETRAS) return [];
  return catalogo
    .map((modelo) => ({ modelo, puntos: parecido(nombreVehiculo(modelo), buscadas) }))
    .filter(({ puntos }) => puntos > 0)
    .sort((a, b) => b.puntos - a.puntos || b.modelo.frecuencia - a.modelo.frecuencia)
    .slice(0, MAXIMO)
    .map(({ modelo }) => modelo);
}
