import { describe, expect, it } from 'vitest';
import { eventoWeb, rutaSinDatos, textoSinDatos } from './registro.js';

describe('rutaSinDatos', () => {
  it.each([
    ['/taller/configuracion/pagos', '/taller/configuracion/pagos'],
    ['/taller/ordenes/3f0c7a52-1111-4222-8333-444455556666', '/taller/ordenes/:id'],
    ['/cotizacion/abcdef', '/cotizacion/:token'],
    ['/m/abc', '/m/:token'],
    ['/calificar/xyz?token=secreto#parte', '/calificar/:token'],
    ['/definir-clave?token=secreto', '/definir-clave'],
    ['/', '/'],
  ])('deja %s como %s', (ruta, esperada) => {
    expect(rutaSinDatos(ruta)).toBe(esperada);
  });
});

describe('textoSinDatos', () => {
  it('quita correos, teléfonos, tokens y direcciones con enlaces privados', () => {
    const texto = textoSinDatos(
      `Falló ana@correo.example +57 300 123 4567 ${'aB3'.repeat(12)} en https://t.tallerlab.example/m/abc?x=1`,
    );
    expect(texto).toBe('Falló [correo] [número] [token] en https://t.tallerlab.example/m/:token');
  });

  it.each(['a', 'a@', 'a@a.', '1 ', 'http://a', 'a-'])(
    'limpia en tiempo lineal una entrada hostil de "%s"',
    (parte) => {
      const inicio = performance.now();
      textoSinDatos(`${parte.repeat(100_000 / parte.length)}!`);
      expect(performance.now() - inicio).toBeLessThan(500);
    },
  );

  it('conserva el archivo y la línea de la pila', () => {
    const pila = 'at f (https://t.tallerlab.example/_next/static/chunks/0a1b2c3d.js:1:23456)';
    expect(textoSinDatos(pila)).toBe(pila);
  });
});

describe('eventoWeb', () => {
  const visita = '3f0c7a52-1111-4222-8333-444455556666';

  it('limpia lo que llega y recorta los textos largos', () => {
    const evento = eventoWeb.parse({
      tipo: 'error',
      visita,
      pagina: '/cotizacion/abc?x=1',
      mensaje: 'x '.repeat(2000),
    });
    expect(evento).toMatchObject({ tipo: 'error', pagina: '/cotizacion/:token' });
    expect(evento.tipo === 'error' && evento.mensaje.length).toBe(500);
  });

  it('cambia los caracteres de control por espacios y deja los saltos de la pila', () => {
    const evento = eventoWeb.parse({
      tipo: 'error',
      visita,
      pagina: '/a\u001b[J',
      mensaje: 'uno\n\u001b]0;dos\u009b',
      pila: 'uno\n\u001bdos',
    });
    expect(evento).toMatchObject({
      pagina: '/a [J',
      mensaje: 'uno  ]0;dos ',
      pila: 'uno\n dos',
    });
  });

  it('un rechazo de tarjeta guarda el motivo sin ningún dígito ni el correo', () => {
    const evento = eventoWeb.parse({
      tipo: 'tarjeta-rechazada',
      visita,
      pagina: '/taller/suscripcion',
      motivo: 'Error general 4111/1111 05/31 cvc 123 ana@correo.example',
      tarjeta: '4111111111111111',
    });
    expect(evento).toEqual({
      tipo: 'tarjeta-rechazada',
      visita,
      pagina: '/taller/suscripcion',
      motivo: 'Error general ####/#### ##/## cvc ### [correo]',
    });
  });

  it('rechaza una visita inventada', () => {
    expect(eventoWeb.safeParse({ tipo: 'pagina', visita: 'ana', pagina: '/' }).success).toBe(false);
  });
});
