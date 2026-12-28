export class StockInsuficienteError extends Error {
  constructor(readonly repuestoId: string) {
    super('No hay stock suficiente');
    this.name = 'StockInsuficienteError';
  }
}

const dosDecimales = (valor: number): number => Math.round(valor * 100) / 100;

/** Costo promedio ponderado tras una compra. Con stock en cero manda el costo nuevo. */
export function costoPromedio(
  stock: number,
  costoActual: number,
  cantidad: number,
  costoCompra: number,
): number {
  const existente = Math.max(stock, 0);
  return dosDecimales((existente * costoActual + cantidad * costoCompra) / (existente + cantidad));
}

/** El stock nunca queda negativo: lanza si el cambio lo dejaría por debajo de cero. */
export function stockTras(repuestoId: string, stock: number, cambio: number): number {
  const nuevo = dosDecimales(stock + cambio);
  if (nuevo < 0) throw new StockInsuficienteError(repuestoId);
  return nuevo;
}

/** Solo avisa al cruzar el mínimo, no en cada movimiento posterior. */
export function cruzoMinimo(antes: number, despues: number, minimo: number): boolean {
  return minimo > 0 && antes > minimo && despues <= minimo;
}
