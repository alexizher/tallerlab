import { conceptoDePago, type ResumenPagos } from '@tallerlab/contracts';
import type { PagoConsultado } from '../domain/puertos.js';
import { saldoDe } from '../domain/saldo.js';

/** Lo pagado, lo que falta y cada pago con su concepto. */
export function resumenDePagos(total: number, pagos: readonly PagoConsultado[]): ResumenPagos {
  const { pagado, saldo, aFavor } = saldoDe(total, pagos);
  return {
    total,
    pagado,
    saldo,
    aFavor,
    pagos: pagos.map((pago) => ({
      id: pago.id,
      tipo: pago.tipo,
      metodo: pago.metodo,
      valor: pago.valor,
      registradoEn: pago.registradoEn.toISOString(),
      concepto: conceptoDePago(pago.tipo, pago.descripcionPropuesta),
    })),
  };
}
