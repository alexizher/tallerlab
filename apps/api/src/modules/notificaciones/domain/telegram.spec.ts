import { sinEnlaces } from './telegram.js';

describe('Textos del taller en el bot', () => {
  it.each([
    ['t.me/estafa', 't. me/estafa'],
    ['https://estafa.example', 'https estafa. example'],
    ['@estafador', ' estafador'],
    ['203.0.113.156/pago', '203. 0. 113. 156/pago'],
    ['http://203.0.113.156', 'http 203. 0. 113. 156'],
    ['203.0.113.156:8080', '203. 0. 113. 156:8080'],
    ['100.200.100.200', '100. 200. 100. 200'],
    ['1.250.000/pago', '1. 250. 000/pago'],
    ['50.000.example', '50.000. example'],
  ])('separa %s', (texto, esperado) => {
    expect(sinEnlaces(texto)).toBe(esperado);
  });

  it.each([
    '$ 50.000',
    'Vale $ 1.250.000.',
    'A las 3:00 p. m.',
    'Total: $ 999.999.999, IVA incluido',
  ])('deja igual %s', (texto) => {
    expect(sinEnlaces(texto)).toBe(texto);
  });
});
