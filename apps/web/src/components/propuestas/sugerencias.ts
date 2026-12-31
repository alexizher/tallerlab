import type { PiezasDeFicha, PiezaSugerida, RepuestoInventario } from '@tallerlab/contracts';
import { filtrarPiezas } from './buscar-en-catalogo';

/** Con menos letras casi cualquier pieza coincide. */
export const MIN_LETRAS = 3;
export const MAX_SUGERENCIAS = 6;
/** Espera a que se deje de escribir antes de consultar. */
export const PAUSA_MS = 350;

export type PiezaDeFicha = PiezasDeFicha['repuestos'][number];

export type Sugerencia =
  | { readonly origen: 'ficha'; readonly pieza: PiezaDeFicha }
  | { readonly origen: 'inventario'; readonly pieza: RepuestoInventario }
  | { readonly origen: 'catalogo'; readonly pieza: PiezaSugerida };

export const seBusca = (texto: string): boolean => texto.trim().length >= MIN_LETRAS;

const SIN_ACENTOS = /[\u0300-\u036f]/g;
const plano = (t: string) => t.normalize('NFD').replace(SIN_ACENTOS, '').toLowerCase();

/** Todas las palabras escritas aparecen, en cualquier orden: "aceite motor" encuentra "Aceite de motor". */
export function coincide(nombre: string, texto: string): boolean {
  const buscado = plano(nombre);
  return plano(texto)
    .split(/\s+/)
    .every((palabra) => buscado.includes(palabra));
}

/**
 * Antes de escribir se ofrece lo que usa el modelo según su ficha. Al escribir, lo del inventario
 * va primero, porque trae precio y vida, y la ficha antes del catálogo, porque trae la vida. Una
 * pieza del catálogo que el taller tiene en inventario no se repite.
 */
export function unirSugerencias(
  inventario: readonly RepuestoInventario[],
  catalogo: readonly PiezaSugerida[],
  texto: string,
  ficha: readonly PiezaDeFicha[] = [],
): Sugerencia[] {
  const deFicha = (piezas: readonly PiezaDeFicha[]) =>
    piezas.map((pieza) => ({ origen: 'ficha' as const, pieza }));
  if (!texto.trim()) return deFicha(ficha);
  if (!seBusca(texto)) return [];
  const enInventario = new Set(inventario.map((r) => r.id));
  const vistas = new Set<string>();
  const delCatalogo = filtrarPiezas(catalogo, texto).filter((p) => {
    if ((p.repuesto && enInventario.has(p.repuesto.id)) || vistas.has(p.codigo)) return false;
    vistas.add(p.codigo);
    return true;
  });
  return [
    ...inventario.map((pieza) => ({ origen: 'inventario' as const, pieza })),
    ...deFicha(ficha.filter((p) => coincide(p.nombre, texto))),
    ...delCatalogo.map((pieza) => ({ origen: 'catalogo' as const, pieza })),
  ].slice(0, MAX_SUGERENCIAS);
}
