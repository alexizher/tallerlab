export interface PagoHecho {
  readonly tipo: 'ABONO_RECEPCION' | 'ANTICIPO_PROPUESTA' | 'CIERRE' | 'DEVOLUCION';
  readonly valor: number;
}

export interface Saldo {
  readonly total: number;
  readonly pagado: number;
  readonly saldo: number;
  readonly aFavor: number;
}

const TIPOS_ANTICIPADOS: readonly PagoHecho['tipo'][] = ['ABONO_RECEPCION', 'ANTICIPO_PROPUESTA'];

const pesos = (valor: number): number => Math.round(valor * 100) / 100;

/**
 * Saldo de la orden: lo pagado por anticipado (abonos y anticipos) menos lo que ya se devolvió,
 * contra el total. Las devoluciones se guardan con valor positivo.
 */
export function saldoDe(total: number, pagos: readonly PagoHecho[]): Saldo {
  const sumar = (tipos: readonly PagoHecho['tipo'][]): number =>
    pagos.filter((pago) => tipos.includes(pago.tipo)).reduce((suma, pago) => suma + pago.valor, 0);
  const pagado = pesos(sumar(TIPOS_ANTICIPADOS) - sumar(['DEVOLUCION']));

  return {
    total,
    pagado,
    saldo: pesos(Math.max(0, total - pagado)),
    aFavor: pesos(Math.max(0, pagado - total)),
  };
}
