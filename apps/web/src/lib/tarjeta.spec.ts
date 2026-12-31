import { describe, expect, it } from 'vitest';
import {
  errorDeVencimiento,
  formatearNumero,
  formatearVencimiento,
  franquiciaDe,
  leerVencimiento,
  posicionTrasDigitos,
  tarjetaVisibleDe,
} from './tarjeta';

describe('franquicia de la tarjeta', () => {
  it.each([
    ['4', 'visa'],
    ['5105 10', 'mastercard'],
    ['2221', 'mastercard'],
    ['2720', 'mastercard'],
    ['34', 'amex'],
    ['37', 'amex'],
    ['36', 'diners'],
    ['305', 'diners'],
    ['5018', 'maestro'],
  ])('reconoce %s como %s', (numero, franquicia) => {
    expect(franquiciaDe(numero)).toBe(franquicia);
  });

  it.each(['', '5', '2', '2721', '9'])('con "%s" todavía no dice ninguna', (numero) => {
    expect(franquiciaDe(numero)).toBeNull();
  });
});

describe('número de la tarjeta', () => {
  it.each([
    ['4111111111111111', '4111 1111 1111 1111'],
    ['41111111111111112222', '4111 1111 1111 1111'],
    ['378282246310005', '3782 822463 10005'],
    ['30569309025904', '3056 930902 5904'],
    ['4111-11a', '4111 11'],
  ])('agrupa %s', (escrito, visto) => {
    expect(formatearNumero(escrito)).toBe(visto);
  });

  it('conserva el cursor después de los mismos dígitos', () => {
    expect(posicionTrasDigitos('4111 1', 5)).toBe(6);
    expect(posicionTrasDigitos('4111 1', 4)).toBe(4);
    expect(posicionTrasDigitos('4111 1', 0)).toBe(0);
  });
});

describe('vencimiento', () => {
  it.each([
    ['0', '0'],
    ['05', '05'],
    ['053', '05/3'],
    ['0531', '05/31'],
    ['5', '05'],
    ['5/31', '05/31'],
    ['1/31', '01/31'],
    ['12/31', '12/31'],
    ['05/2031', '05/31'],
    ['05 / 31', '05/31'],
    ['05/', '05'],
  ])('escribir "%s" muestra "%s"', (escrito, visto) => {
    expect(formatearVencimiento(escrito)).toBe(visto);
  });

  it('separa mes y año completos para PagoSim', () => {
    expect(leerVencimiento('05/31')).toEqual({ mes: '05', anio: '2031' });
    expect(leerVencimiento('13/31')).toBeNull();
    expect(leerVencimiento('05/3')).toBeNull();
  });

  it('acepta la tarjeta hasta el último día de su mes', () => {
    expect(errorDeVencimiento('12/26', new Date(2026, 11, 31, 23))).toBe('');
    expect(errorDeVencimiento('12/26', new Date(2027, 0, 1))).toBe('La tarjeta está vencida.');
    expect(errorDeVencimiento('13/31', new Date(2026, 11, 28))).toContain('05/31');
  });
});

describe('tarjeta visible', () => {
  it('da la marca y solo los últimos cuatro dígitos', () => {
    expect(tarjetaVisibleDe('4111 1111 1111 1234', '05', '2031')).toEqual({
      marca: 'visa',
      ultimosCuatro: '1234',
      vence: '2031-05',
    });
    expect(tarjetaVisibleDe('9999 9999 9999 5678', '12', '2030')).toEqual({
      marca: null,
      ultimosCuatro: '5678',
      vence: '2030-12',
    });
  });

  it('sin el número o la fecha completos no da nada', () => {
    expect(tarjetaVisibleDe('4111 1111', '05', '2031')).toBeUndefined();
    expect(tarjetaVisibleDe('4111 1111 1111 1234', '', '')).toBeUndefined();
  });
});
