import { AggregateRoot, DomainEvent, Entity, Result, ValueObject } from './index.js';

class Creado extends DomainEvent<{ nombre: string }> {
  readonly type = 'prueba.creado';
}

class Prueba extends AggregateRoot {
  static crear(id: string, nombre: string): Prueba {
    const prueba = new Prueba(id);
    prueba.record(new Creado(id, { nombre }));
    return prueba;
  }
}

class Otra extends Entity {}

class Dinero extends ValueObject<{ monto: number; moneda: string }> {
  static de(monto: number, moneda = 'COP'): Dinero {
    return new Dinero({ monto, moneda });
  }
}

describe('Result', () => {
  it('representa éxito y fallo', () => {
    expect(Result.ok(5)).toEqual({ ok: true, value: 5 });
    expect(Result.fail('mal')).toEqual({ ok: false, error: 'mal' });
  });
});

describe('AggregateRoot', () => {
  it('entrega los eventos registrados una sola vez', () => {
    const prueba = Prueba.crear('a1', 'x');

    const eventos = prueba.pullEvents();

    expect(eventos).toHaveLength(1);
    expect(eventos[0]).toMatchObject({
      type: 'prueba.creado',
      aggregateId: 'a1',
      payload: { nombre: 'x' },
    });
    expect(eventos[0]?.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(prueba.pullEvents()).toHaveLength(0);
  });
});

describe('Entity', () => {
  it('compara por tipo e identidad', () => {
    expect(new Prueba('a').equals(new Prueba('a'))).toBe(true);
    expect(new Prueba('a').equals(new Prueba('b'))).toBe(false);
    expect(new Prueba('a').equals(new Otra('a'))).toBe(false);
  });
});

describe('ValueObject', () => {
  it('compara por valor y es inmutable', () => {
    const diez = Dinero.de(10);

    expect(diez.equals(Dinero.de(10))).toBe(true);
    expect(diez.equals(Dinero.de(10, 'USD'))).toBe(false);
    expect(Object.isFrozen((diez as unknown as { props: object }).props)).toBe(true);
  });
});
