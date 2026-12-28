import { METODOS_PAGO, type CajaDiaria, type CerrarCaja } from '@tallerlab/contracts';
import { Result } from '../../../shared/domain/result.js';

type Saldos = CajaDiaria['esperado'];
const centavos = (valor: number) => Math.round(valor * 100);

export function calcularEsperado(
  baseEfectivo: number,
  egresos: readonly { valor: number }[],
  pagos: readonly { metodo: keyof Saldos; total: number }[],
): Saldos {
  const esperado: Saldos = { EFECTIVO: 0, BREB: 0, TARJETA: 0, TRANSFERENCIA: 0, OTRO: 0 };
  for (const { metodo, total } of pagos) esperado[metodo] = centavos(total);
  esperado.EFECTIVO += centavos(baseEfectivo);
  for (const { valor } of egresos) esperado.EFECTIVO -= centavos(valor);
  for (const medio of METODOS_PAGO) esperado[medio] /= 100;
  return esperado;
}

export function conciliar(esperado: Saldos, { contado, nota }: CerrarCaja) {
  const diferencia = { ...contado };
  for (const medio of METODOS_PAGO) {
    diferencia[medio] = (centavos(contado[medio]) - centavos(esperado[medio])) / 100;
  }
  if (!nota && Object.values(diferencia).some((valor) => valor !== 0)) {
    return Result.fail('NOTA_REQUERIDA' as const);
  }
  return Result.ok({ esperado, contado, diferencia, nota: nota ?? null });
}
