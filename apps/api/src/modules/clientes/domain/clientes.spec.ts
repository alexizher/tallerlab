import { kmPermitido, soloDefinidos, validarDatosMoto } from './datos-moto.js';
import { Placa } from './placa.js';

const ahora = new Date('2026-10-29T12:00:00Z');

describe('Placa', () => {
  it('normaliza mayúsculas, espacios y guiones', () => {
    const placa = Placa.crear(' abc-12d ');

    expect(placa.ok && placa.value.valor).toBe('ABC12D');
  });

  it('acepta la placa vieja sin letra final', () => {
    const placa = Placa.crear('abc 12');
    expect(placa.ok && placa.value.valor).toBe('ABC12');
  });

  it('acepta la placa de carro y dice de qué tipo es', () => {
    const carro = Placa.crear('abc-123');
    const moto = Placa.crear('ABC12D');
    expect(carro.ok && [carro.value.valor, carro.value.tipo]).toEqual(['ABC123', 'CARRO']);
    expect(moto.ok && moto.value.tipo).toBe('MOTO');
  });

  it('rechaza formatos incompletos o de otro país', () => {
    for (const mala of ['123ABC', 'AB12CD', 'ABC1', 'ABC1DE', '']) {
      expect(Placa.crear(mala)).toEqual({ ok: false, error: 'PLACA_INVALIDA' });
    }
  });
});

describe('validarDatosMoto', () => {
  const datos = { marca: 'Kuntur', modelo: 'KMAX', anio: 2024, cilindraje: 155, kmActual: 0 };

  it('acepta datos válidos y el modelo del año siguiente', () => {
    expect(validarDatosMoto(datos, ahora, 'MOTO').ok).toBe(true);
    expect(validarDatosMoto({ anio: 2027 }, ahora, 'MOTO').ok).toBe(true);
  });

  it('rechaza año, cilindraje y km fuera de rango', () => {
    expect(validarDatosMoto({ anio: 2028 }, ahora, 'MOTO')).toEqual({
      ok: false,
      error: 'ANIO_INVALIDO',
    });
    expect(validarDatosMoto({ anio: 1949 }, ahora, 'MOTO')).toEqual({
      ok: false,
      error: 'ANIO_INVALIDO',
    });
    expect(validarDatosMoto({ cilindraje: 49 }, ahora, 'MOTO')).toEqual({
      ok: false,
      error: 'CILINDRAJE_INVALIDO',
    });
    expect(validarDatosMoto({ cilindraje: 2501 }, ahora, 'MOTO')).toEqual({
      ok: false,
      error: 'CILINDRAJE_INVALIDO',
    });
    expect(validarDatosMoto({ kmActual: -1 }, ahora, 'MOTO')).toEqual({
      ok: false,
      error: 'KM_INVALIDO',
    });
  });

  it('el cilindraje de un carro tiene su propio rango', () => {
    expect(validarDatosMoto({ cilindraje: 4000 }, ahora, 'CARRO').ok).toBe(true);
    expect(validarDatosMoto({ cilindraje: 125 }, ahora, 'CARRO')).toEqual({
      ok: false,
      error: 'CILINDRAJE_INVALIDO',
    });
  });

  it('el odómetro no retrocede', () => {
    expect(kmPermitido(1000, 1000)).toBe(true);
    expect(kmPermitido(1000, 1500)).toBe(true);
    expect(kmPermitido(1000, 999)).toBe(false);
  });

  it('descarta los campos sin valor', () => {
    expect(soloDefinidos({ marca: 'Nativa', modelo: undefined })).toEqual({ marca: 'Nativa' });
  });
});
