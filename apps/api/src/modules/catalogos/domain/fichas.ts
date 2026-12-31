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
  Object.keys(MARCA_POR_LINEA).reduce((t, linea) => t.replaceAll(linea, ' '), texto.toLowerCase());

/** Letras que, después del número, nombran otra moto: "Centella 150 NS", "Z250 SL". */
const OTRA_MOTO = '(?![^0-9a-z]*(?:ns|as|rs|sl)(?![a-z]))';

/**
 * Busca el nombre sin importar espacios ni guiones, pero con el número completo: "R3" no está en
 * "XSR300".
 */
function patronDe(nombre: string): RegExp {
  const partes = nombre.toLowerCase().match(/[0-9]+|[a-z]/g) ?? [];
  const inicio = /^[0-9]/.test(partes[0] ?? '') ? '(?<![0-9])' : '';
  const fin = /[0-9]$/.test(partes.at(-1) ?? '') ? `(?![0-9])${OTRA_MOTO}` : '';
  return new RegExp(`${inicio}${partes.join('[^0-9a-z]*')}${fin}`);
}

/**
 * Letras del nombre que aparecen en lo que dice la moto; 0 si no corresponde. La línea se puede
 * omitir ("NS 200"), salvo cuando después de ella viene el número: "150" a secas no es "Centella 150".
 */
function largoDeNombre(nombre: string, textoMoto: string): number {
  const corto = sinLinea(nombre);
  const largo = plano(corto).length;
  if (largo === 0) return 0;
  const exigeLinea = /^[0-9]/.test(plano(corto)) && plano(corto) !== plano(nombre);
  const corresponde = exigeLinea
    ? patronDe(nombre).test(textoMoto)
    : patronDe(corto).test(sinLinea(textoMoto));
  return corresponde ? largo : 0;
}

/** Un nombre de la ficha (modelo o variante) aparece en lo que dice la moto. */
const largoCoincidencia = (ficha: FichaTecnica, textoMoto: string): number =>
  Math.max(...[ficha.modelo, ...ficha.variantes].map((n) => largoDeNombre(n, textoMoto)));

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
  const textoMoto = `${marca} ${modelo}`.toLowerCase();
  const marcaMoto = marcaReal(marca);
  return fichas
    .filter((f) => plano(f.marca) === marcaMoto || plano(modelo).includes(plano(f.marca)))
    .map((f) => ({ f, largo: largoCoincidencia(f, textoMoto) }))
    .filter(({ largo }) => largo > 0)
    .sort((a, b) => b.largo - a.largo)
    .map(({ f }) => f);
}
