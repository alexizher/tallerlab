import type { FRANQUICIAS, TarjetaVisible } from '@tallerlab/contracts';

export type Franquicia = (typeof FRANQUICIAS)[number];

/** Basta el comienzo del número. Maestro va antes que Mastercard: comparten el 5. */
const PATRONES: readonly (readonly [Franquicia, RegExp])[] = [
  ['visa', /^4/],
  ['amex', /^3[47]/],
  ['diners', /^3(?:0[0-5]|[689])/],
  ['maestro', /^(?:5018|5020|5038|6304|6759|676[1-3])/],
  ['mastercard', /^(?:5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/],
];

const LARGO: Partial<Record<Franquicia, number>> = { visa: 16, mastercard: 16, amex: 15 };
const LARGO_MAXIMO = 19;
const SIGLO = 2000;

const soloDigitos = (texto: string) => texto.replace(/\D/g, '');

export function franquiciaDe(numero: string): Franquicia | null {
  const digitos = soloDigitos(numero);
  return PATRONES.find(([, patron]) => patron.test(digitos))?.[0] ?? null;
}

/** Marca, últimos cuatro dígitos y vencimiento: la persona la reconoce sin guardar el número. */
export function tarjetaVisibleDe(
  numero: string,
  mes: string,
  anio: string,
): TarjetaVisible | undefined {
  const digitos = soloDigitos(numero);
  if (digitos.length < 13 || !mes || !anio) return undefined;
  return {
    marca: franquiciaDe(numero),
    ultimosCuatro: digitos.slice(-4),
    vence: `${anio}-${mes}`,
  };
}

/** Agrupa como en el plástico: 4-6-5 en American Express y Diners, de a cuatro en las demás. */
export function formatearNumero(texto: string): string {
  const franquicia = franquiciaDe(texto);
  const digitos = soloDigitos(texto).slice(0, (franquicia && LARGO[franquicia]) ?? LARGO_MAXIMO);
  const enTres = franquicia === 'amex' || (franquicia === 'diners' && digitos.length <= 14);
  const grupos = enTres
    ? [digitos.slice(0, 4), digitos.slice(4, 10), digitos.slice(10)]
    : (digitos.match(/.{1,4}/g) ?? []);
  return grupos.filter(Boolean).join(' ');
}

/** Lo que se escribe, o lo que autocompleta el navegador ("05/2031"), como MM/AA. */
export function formatearVencimiento(texto: string): string {
  const [, mesSuelto, resto] = /^\s*(\d)\s*[/-]\s*(.*)$/.exec(texto) ?? [];
  let digitos = soloDigitos(mesSuelto ? `0${mesSuelto}${resto}` : texto);
  // Ningún mes empieza por 2 o más: "5" ya es mayo.
  if (/^[2-9]/.test(digitos)) digitos = `0${digitos}`;
  const mes = digitos.slice(0, 2);
  const anio = digitos.length >= 6 ? digitos.slice(4, 6) : digitos.slice(2, 4);
  return anio || mesSuelto ? `${mes}/${anio}` : mes;
}

/** Mes y año completos como los pide PagoSim, o null si la fecha no existe. */
export function leerVencimiento(texto: string): { mes: string; anio: string } | null {
  const [, mes, anio] = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(texto) ?? [];
  return mes && anio ? { mes, anio: String(SIGLO + Number(anio)) } : null;
}

/** Mensaje para la persona, o vacío si la fecha sirve. La tarjeta vale hasta el fin del mes. */
export function errorDeVencimiento(texto: string, ahora: Date): string {
  const fecha = leerVencimiento(texto);
  if (!fecha) return 'Escribe el mes y el año como aparecen en la tarjeta, por ejemplo 05/31.';
  return new Date(Number(fecha.anio), Number(fecha.mes), 1) > ahora
    ? ''
    : 'La tarjeta está vencida.';
}

/** Dónde dejar el cursor para que siga después de los mismos dígitos al agregar espacios. */
export function posicionTrasDigitos(texto: string, digitos: number): number {
  if (digitos === 0) return 0;
  let vistos = 0;
  for (let i = 0; i < texto.length; i++) {
    if (/\d/.test(texto.charAt(i)) && ++vistos === digitos) return i + 1;
  }
  return texto.length;
}
