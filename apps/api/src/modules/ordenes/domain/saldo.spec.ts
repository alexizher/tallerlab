import { PagoHecho, saldoDe } from './saldo.js';

const abono = (valor: number): PagoHecho => ({ tipo: 'ABONO_RECEPCION', valor });
const anticipo = (valor: number): PagoHecho => ({ tipo: 'ANTICIPO_PROPUESTA', valor });

describe('saldoDe', () => {
  it('sin pagos el saldo es el total', () => {
    expect(saldoDe(500000, [])).toEqual({ total: 500000, pagado: 0, saldo: 500000, aFavor: 0 });
  });

  it('descuenta abono y anticipos', () => {
    const saldo = saldoDe(500000, [abono(100000), anticipo(150000)]);

    expect(saldo).toEqual({ total: 500000, pagado: 250000, saldo: 250000, aFavor: 0 });
  });

  it('ignora pagos de cierre', () => {
    const cierre: PagoHecho = { tipo: 'CIERRE', valor: 300000 };

    expect(saldoDe(500000, [abono(100000), cierre]).pagado).toBe(100000);
  });

  it('si lo pagado supera el total el saldo es cero y queda a favor', () => {
    const saldo = saldoDe(80000, [abono(100000)]);

    expect(saldo).toEqual({ total: 80000, pagado: 100000, saldo: 0, aFavor: 20000 });
  });

  it('redondea a centavos', () => {
    expect(saldoDe(10, [abono(0.1), anticipo(0.2)]).pagado).toBe(0.3);
    expect(saldoDe(100.333, []).saldo).toBe(100.33);
  });
});

describe('saldoDe con devoluciones', () => {
  const devolucion = (valor: number): PagoHecho => ({ tipo: 'DEVOLUCION', valor });

  it('al devolver todo lo que había a favor, aFavor queda en cero', () => {
    const saldo = saldoDe(80000, [abono(100000), devolucion(20000)]);

    expect(saldo).toEqual({ total: 80000, pagado: 80000, saldo: 0, aFavor: 0 });
  });

  it('una devolución parcial deja el resto a favor', () => {
    expect(saldoDe(80000, [abono(100000), devolucion(5000)]).aFavor).toBe(15000);
  });

  it('descuenta devoluciones de abonos y anticipos juntos', () => {
    const saldo = saldoDe(100000, [abono(60000), anticipo(70000), devolucion(30000)]);

    expect(saldo).toMatchObject({ pagado: 100000, saldo: 0, aFavor: 0 });
  });

  it('redondea a centavos', () => {
    expect(saldoDe(10, [abono(0.3), devolucion(0.1)]).pagado).toBe(0.2);
  });
});
