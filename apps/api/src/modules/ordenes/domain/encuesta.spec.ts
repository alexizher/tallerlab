import { Encuesta } from './encuesta.js';

describe('Encuesta de entrega', () => {
  it('se responde con 1 a 5 estrellas y comentario opcional', () => {
    const r = Encuesta.responder('ENTREGADA', 4, '  Muy rápido  ');

    expect(r).toEqual({ ok: true, value: expect.any(Encuesta) });
    expect(r.ok && r.value.estrellas).toBe(4);
    expect(r.ok && r.value.comentario).toBe('Muy rápido');
  });

  it('un comentario vacío queda en null', () => {
    const r = Encuesta.responder('ENTREGADA', 5, '   ');
    expect(r.ok && r.value.comentario).toBeNull();
    expect(Encuesta.responder('ENTREGADA', 5, null).ok).toBe(true);
  });

  it('solo se responde cuando la moto ya se entregó', () => {
    expect(Encuesta.responder('PAGADA', 5, null)).toEqual({ ok: false, error: 'NO_ENTREGADA' });
  });

  it.each([
    [1, true],
    [2, true],
    [3, true],
    [4, false],
    [5, false],
  ])('calificación %i requiere seguimiento %s', (estrellas, requiereSeguimiento) => {
    const encuesta = Encuesta.responder('ENTREGADA', estrellas, null);
    expect(encuesta.ok && encuesta.value.requiereSeguimiento()).toBe(requiereSeguimiento);
  });

  it('rechaza estrellas fuera de 1 a 5 o con decimales', () => {
    for (const estrellas of [0, 6, 3.5]) {
      expect(Encuesta.responder('ENTREGADA', estrellas, null)).toEqual({
        ok: false,
        error: 'ESTRELLAS_INVALIDAS',
      });
    }
  });
});
