import type { ResumenPagos } from '@tallerlab/contracts';
import { describe, expect, it } from 'vitest';
import {
  cuerpoDevolucion,
  cuerpoPagoRecepcion,
  sinSaldo,
  textoBotonCobro,
  textoPagada,
} from './pagos';

const pago = (tipo: ResumenPagos['pagos'][number]['tipo'], valor: number) => ({
  id: '00000000-0000-4000-8000-000000000001',
  tipo,
  metodo: 'EFECTIVO' as const,
  valor,
  registradoEn: '2026-12-11T15:00:00.000Z',
  concepto: tipo,
});

describe('cobro al cierre', () => {
  it('con saldo pide registrar el pago por el saldo', () => {
    expect(sinSaldo({ saldo: 50_000 })).toBe(false);
    expect(textoBotonCobro({ saldo: 50_000 })).toMatch(/^Registrar pago de \$\s?50\.000$/);
  });

  it('con saldo cero solo marca pagada', () => {
    expect(sinSaldo({ saldo: 0 })).toBe(true);
    expect(textoBotonCobro({ saldo: 0 })).toBe('Marcar pagada');
  });
});

describe('línea de orden pagada', () => {
  it('usa el pago de cierre si lo hay', () => {
    const resumen: ResumenPagos = {
      total: 100_000,
      pagado: 100_000,
      saldo: 0,
      aFavor: 0,
      pagos: [pago('ABONO_RECEPCION', 40_000), pago('CIERRE', 60_000)],
    };
    expect(textoPagada(resumen)).toMatch(/^Pagada con Efectivo: \$\s?60\.000\.$/);
  });

  it('sin cierre, los anticipos cubrieron la orden', () => {
    const resumen: ResumenPagos = {
      total: 80_000,
      pagado: 100_000,
      saldo: 0,
      aFavor: 20_000,
      pagos: [pago('ABONO_RECEPCION', 100_000)],
    };
    expect(textoPagada(resumen)).toMatch(/^Pagada con anticipos: \$\s?100\.000\.$/);
  });
});

describe('pago en la recepción', () => {
  it('sin medio ni anticipo no agrega nada', () => {
    expect(
      cuerpoPagoRecepcion({ medioPrevisto: null, anticipo: '', metodoAnticipo: 'EFECTIVO' }),
    ).toEqual({});
  });

  it('manda el medio previsto y el anticipo con su medio', () => {
    expect(
      cuerpoPagoRecepcion({ medioPrevisto: 'BREB', anticipo: '50000', metodoAnticipo: 'BREB' }),
    ).toEqual({ medioPrevisto: 'BREB', anticipo: { valor: 50_000, metodo: 'BREB' } });
  });

  it('ignora un anticipo en cero o que no es número', () => {
    expect(
      cuerpoPagoRecepcion({ medioPrevisto: null, anticipo: '0', metodoAnticipo: 'EFECTIVO' }),
    ).toEqual({});
    expect(
      cuerpoPagoRecepcion({ medioPrevisto: null, anticipo: 'abc', metodoAnticipo: 'EFECTIVO' }),
    ).toEqual({});
  });

  it('respeta los decimales del campo numérico', () => {
    expect(
      cuerpoPagoRecepcion({ medioPrevisto: null, anticipo: '50.5', metodoAnticipo: 'EFECTIVO' }),
    ).toEqual({ anticipo: { valor: 50.5, metodo: 'EFECTIVO' } });
  });
});

describe('cuerpoDevolucion', () => {
  it('arma el cuerpo con el valor redondeado y la nota recortada', () => {
    expect(cuerpoDevolucion(' 20000.456 ', 'BREB', '  sobró el anticipo ')).toEqual({
      valor: 20000.46,
      metodo: 'BREB',
      nota: 'sobró el anticipo',
    });
  });

  it('sin nota no la manda', () => {
    expect(cuerpoDevolucion('5000', 'EFECTIVO', '   ')).toEqual({
      valor: 5000,
      metodo: 'EFECTIVO',
    });
  });

  it('rechaza vacío, cero, negativo y texto', () => {
    for (const valor of ['', '0', '-3', 'abc', '0.001'])
      expect(cuerpoDevolucion(valor, 'OTRO', '')).toBeNull();
  });
});

describe('línea de pagos con devolución', () => {
  it('Pagada con anticipos usa lo pagado neto', () => {
    const resumen: ResumenPagos = {
      total: 80_000,
      pagado: 80_000,
      saldo: 0,
      aFavor: 0,
      pagos: [pago('ABONO_RECEPCION', 100_000), pago('DEVOLUCION', 20_000)],
    };
    expect(textoPagada(resumen)).toMatch(/^Pagada con anticipos: \$\s?80\.000\.$/);
  });
});
