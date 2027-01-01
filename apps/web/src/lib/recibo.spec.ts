import { describe, expect, it } from 'vitest';
import { diaEnPalabras, reglaDePagina, textoConcepto, textoMedio } from './recibo';

describe('recibo', () => {
  it('Bre-B con comprobante lo dice, y sin él queda solo el medio', () => {
    expect(textoMedio({ metodo: 'BREB', conComprobante: true })).toBe(
      'Bre-B (comprobante adjunto)',
    );
    expect(textoMedio({ metodo: 'BREB', conComprobante: true, referencia: 'M123-9' })).toBe(
      'Bre-B, referencia M123-9',
    );
    expect(textoMedio({ metodo: 'BREB', conComprobante: false })).toBe('Bre-B');
    expect(textoMedio({ metodo: 'EFECTIVO', conComprobante: false })).toBe('Efectivo');
  });

  it('nombra cada tipo de pago', () => {
    expect(textoConcepto('ABONO_RECEPCION')).toBe('Abono al recibir');
    expect(textoConcepto('ANTICIPO_PROPUESTA')).toBe('Anticipo de repuesto');
    expect(textoConcepto('CIERRE')).toBe('Pago al entregar');
  });

  it('la regla de página usa el ancho de la tirilla', () => {
    expect(reglaDePagina(58)).toBe('@page { size: 58mm auto; margin: 2mm; }');
    expect(reglaDePagina(80)).toContain('80mm');
  });

  it('el día de garantía no se corre por la zona horaria', () => {
    expect(diaEnPalabras('2027-03-01')).toBe('1 de marzo de 2027');
  });
});
