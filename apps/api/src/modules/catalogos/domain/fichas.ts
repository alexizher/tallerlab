import { type FichaTecnica, type TipoMotor, tipoDeVehiculo } from '@tallerlab/contracts';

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
    .filter((f) => f.tipo === 'MOTO')
    .filter((f) => plano(f.marca) === marcaMoto || plano(modelo).includes(plano(f.marca)))
    .map((f) => ({ f, largo: largoCoincidencia(f, textoMoto) }))
    .filter(({ largo }) => largo > 0)
    .sort((a, b) => b.largo - a.largo)
    .map(({ f }) => f);
}

export interface VehiculoDeFicha {
  readonly placa: string;
  readonly marca: string;
  readonly modelo: string;
  readonly anio: number | null;
  readonly cilindraje: number | null;
  readonly motor: TipoMotor | null;
}

const sinTildes = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** El nombre como palabra completa: "Rio" no está en "Terios", ni "Mareva 2" en "Mareva 2018". */
function nombraCarro(nombre: string, texto: string): boolean {
  const partes = sinTildes(nombre).match(/[0-9]+|[a-z]+/g) ?? [];
  return new RegExp(`(?<![0-9a-z])${partes.join('[^0-9a-z]*')}(?![0-9a-z])`).test(texto);
}

const enRango = (valor: number | null, desde: number | undefined, hasta: number | undefined) =>
  valor === null || (valor >= (desde ?? -Infinity) && valor <= (hasta ?? Infinity));

/** Lo que el vehículo no dice (año, cilindraje) no descarta la ficha: la escoge el taller. */
function leSirve({ aplica }: FichaTecnica, v: VehiculoDeFicha): boolean {
  if (!aplica) return true;
  return (
    enRango(v.anio, aplica.desdeAnio, aplica.hastaAnio) &&
    enRango(v.cilindraje, aplica.desdeCc, aplica.hastaCc) &&
    (!v.motor || !aplica.motor || v.motor === aplica.motor)
  );
}

/** Las fichas del nombre más preciso: "Grand i10" gana a "i10". Más de una si falta un dato. */
function fichasParaCarro(fichas: readonly FichaTecnica[], v: VehiculoDeFicha): FichaTecnica[] {
  const texto = sinTildes(`${v.marca} ${v.modelo}`);
  const conLargo = fichas
    .filter((f) => f.tipo === 'CARRO' && plano(sinTildes(f.marca)) === plano(sinTildes(v.marca)))
    .map((f) => ({
      f,
      largo: Math.max(
        0,
        ...f.variantes.filter((n) => nombraCarro(n, texto)).map((n) => plano(sinTildes(n)).length),
      ),
    }));
  const mayor = Math.max(0, ...conLargo.map(({ largo }) => largo));
  return conLargo
    .filter(({ f, largo }) => largo > 0 && largo === mayor && leSirve(f, v))
    .map(({ f }) => f);
}

export function fichasParaVehiculo(
  fichas: readonly FichaTecnica[],
  v: VehiculoDeFicha,
): FichaTecnica[] {
  return tipoDeVehiculo(v.placa) === 'CARRO'
    ? fichasParaCarro(fichas, v)
    : fichasParaMoto(fichas, v.marca, v.modelo);
}

/**
 * La ficha con la que se puede llenar sola una cotización. En un carro con dos posibles no se
 * adivina: cambia la cantidad de aceite.
 */
export function fichaSegura(
  fichas: readonly FichaTecnica[],
  v: VehiculoDeFicha,
): FichaTecnica | null {
  const [primera, otra] = fichasParaVehiculo(fichas, v);
  if (!primera || (primera.tipo === 'CARRO' && otra)) return null;
  return primera;
}
