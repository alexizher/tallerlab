import type { ErrorFila, FilaInventario } from '@tallerlab/contracts';

export interface PlanImportacion {
  readonly nuevos: readonly FilaInventario[];
  /** Fila del archivo y cuánto cambia el stock para quedar en la cantidad contada. */
  readonly actualizados: readonly { fila: FilaInventario; id: string; cambioStock: number }[];
  readonly errores: readonly ErrorFila[];
}

/**
 * Decide qué hace cada fila: un código nuevo crea el repuesto; uno que ya existe
 * actualiza sus datos y lleva el stock a la cantidad contada. Un código repetido
 * en el archivo es error, porque no se sabe cuál fila vale.
 */
export function planearImportacion(
  filas: readonly FilaInventario[],
  existentes: ReadonlyMap<string, { id: string; stock: number }>,
): PlanImportacion {
  const vistos = new Map<string, number>();
  const errores: ErrorFila[] = [];
  for (const f of filas) {
    const clave = f.sku.toUpperCase();
    const anterior = vistos.get(clave);
    if (anterior !== undefined) {
      errores.push({ fila: f.fila, mensaje: `El código ${f.sku} ya está en la fila ${anterior}` });
    } else vistos.set(clave, f.fila);
  }
  const nuevos = filas.filter((f) => !existentes.has(f.sku));
  const actualizados = filas.flatMap((f) => {
    const actual = existentes.get(f.sku);
    if (!actual) return [];
    const cambioStock = f.cantidad === undefined ? 0 : f.cantidad - actual.stock;
    return [{ fila: f, id: actual.id, cambioStock }];
  });
  return { nuevos, actualizados, errores };
}
