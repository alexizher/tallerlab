import type { ModeloCatalogo, ModeloPendiente } from '@tallerlab/contracts';

const plano = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

/** Modelos cuya marca y nombre contienen lo escrito, sin mayúsculas ni tildes. */
export function buscarModelos(
  catalogo: readonly ModeloCatalogo[],
  texto: string,
): readonly ModeloCatalogo[] {
  const buscado = plano(texto);
  return buscado
    ? catalogo.filter((m) => plano(`${m.marca} ${m.modelo}`).includes(buscado))
    : catalogo;
}

const cuantos = (n: number, uno: string, varios: string): string =>
  `${n} ${n === 1 ? uno : varios}`;

export function usoDelModelo({
  talleres,
  vehiculos,
}: Pick<ModeloPendiente, 'talleres' | 'vehiculos'>): string {
  return `${cuantos(vehiculos, 'vehículo', 'vehículos')} en ${cuantos(talleres, 'taller', 'talleres')}`;
}
