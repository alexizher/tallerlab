import type { FichaTecnica } from '@tallerlab/contracts';

const plano = (texto: string) => texto.toLowerCase().replace(/[^0-9a-z]/g, '');

/** Marcas que la gente escribe con el nombre de la línea: "Centella" es Rodar. */
const MARCA_POR_LINEA: Readonly<Record<string, string>> = {
  centella: 'rodar',
  titan: 'rodar',
  faena: 'rodar',
  sendero: 'rodar',
  bronce: 'rodar',
};

function marcaReal(marca: string): string {
  const p = plano(marca);
  return MARCA_POR_LINEA[p] ?? p;
}

/** Sin el nombre de la línea: "Centella NS 200" y "NS200" son la misma moto. */
const sinLinea = (texto: string) =>
  Object.keys(MARCA_POR_LINEA).reduce((t, linea) => t.replaceAll(linea, ''), plano(texto));

/** Un nombre de la ficha (modelo o variante) aparece en lo que dice la moto. */
function largoCoincidencia(ficha: FichaTecnica, textoMoto: string): number {
  const nombres = [ficha.modelo, ...ficha.variantes].map(sinLinea).filter(Boolean);
  return Math.max(0, ...nombres.filter((n) => textoMoto.includes(n)).map((n) => n.length));
}

/**
 * Las fichas que corresponden a la moto, la más precisa primero. "NS 200 FI" gana a "NS 200"
 * porque coincide en más letras. Se compara marca y modelo juntos, así "Centella NS 200" de
 * marca "Centella" o modelo "Centella NS200 2019" de marca "Rodar" caen en la misma ficha.
 */
export function fichasParaMoto(
  fichas: readonly FichaTecnica[],
  marca: string,
  modelo: string,
): FichaTecnica[] {
  const textoMoto = sinLinea(`${marca} ${modelo}`);
  const marcaMoto = marcaReal(marca);
  return fichas
    .filter((f) => plano(f.marca) === marcaMoto || plano(modelo).includes(plano(f.marca)))
    .map((f) => ({ f, largo: largoCoincidencia(f, textoMoto) }))
    .filter(({ largo }) => largo > 0)
    .sort((a, b) => b.largo - a.largo)
    .map(({ f }) => f);
}
