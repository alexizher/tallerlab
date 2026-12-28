import { leerTransaccion } from './formatos.js';

describe('razón del proveedor', () => {
  it.each(['x_response_reason_text', 'response_reason_text', 'respuesta'])(
    'conserva %s sin saltos y con longitud acotada',
    (campo) => {
      const resultado = leerTransaccion({
        data: { cod_respuesta: 2, [campo]: 'Fondos\ninsuficientes' },
      });
      expect(resultado.razon).toBe('Fondos insuficientes');
      expect(leerTransaccion({ [campo]: 'a'.repeat(600) }).razon).toHaveLength(500);
    },
  );
  it('no inventa una razón si el proveedor no la entrega', () => {
    expect(leerTransaccion({ cod_respuesta: 2 }).razon).toBeNull();
  });
  it('quita controles Unicode y espacios raros', () => {
    const razon = leerTransaccion({ respuesta: '  a\u0000b\u2028c\u0085d\t\te  ' }).razon;
    expect(razon).toBe('a b c d e');
  });
  it('corta por puntos de código sin partir emojis', () => {
    const razon = leerTransaccion({ respuesta: '😀'.repeat(600) }).razon ?? '';
    expect(Array.from(razon)).toHaveLength(500);
    expect(razon).not.toContain('\uFFFD');
  });
  it('enmascara tarjetas y correos', () => {
    const razon = leerTransaccion({
      respuesta: 'Tarjeta 4111 1111 1111 1111 de ana.paz@example.com rechazada; 4111111111111111',
    }).razon;
    expect(razon).toBe('Tarjeta [número] de [correo] rechazada; [número]');
  });
  it('conserva números cortos como códigos de error', () => {
    expect(leerTransaccion({ respuesta: 'Código 12345 de banco' }).razon).toBe(
      'Código 12345 de banco',
    );
  });
});
