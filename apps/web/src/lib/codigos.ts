import { piezaPorCodigo, type PiezaPorCodigo, type RepuestoInventario } from '@tallerlab/contracts';
import { z } from 'zod';
import type { useSesion } from './sesion';

type Api = ReturnType<typeof useSesion>['api'];

const igual = (a: string, b: string) => a.toLowerCase() === b.trim().toLowerCase();

/** El repuesto que tiene ese código, como SKU o como código adicional. */
export function conCodigo<T extends Pick<RepuestoInventario, 'sku' | 'codigos'>>(
  repuestos: readonly T[],
  codigo: string,
): T | undefined {
  return (
    repuestos.find((r) => igual(r.sku, codigo)) ??
    repuestos.find((r) => r.codigos.some((otro) => igual(otro, codigo)))
  );
}

/** El catálogo viene en mayúsculas: "VALVULA DE ADMISION" queda "Valvula de admision". */
export const enFrase = (texto: string) => `${texto.charAt(0)}${texto.slice(1).toLowerCase()}`;

/** La pieza de los catálogos de partes con ese código; null si no está en ninguno. */
export async function piezaDelCatalogo(api: Api, codigo: string): Promise<PiezaPorCodigo | null> {
  const query = new URLSearchParams({ codigo: codigo.trim() });
  const [pieza] = await api(`/catalogos/piezas?${query}`, z.array(piezaPorCodigo));
  return pieza ?? null;
}
