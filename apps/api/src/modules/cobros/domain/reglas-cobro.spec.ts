import {
  corridaQueCobra,
  despuesDeFallo,
  fechaDeRenovacion,
  puedeResolverCobro,
  siguientePeriodo,
} from './reglas-cobro.js';

const fecha = (iso: string) => new Date(iso);
const AHORA = fecha('2026-11-22T12:00:00Z');

describe('siguiente periodo mensual', () => {
  it('continúa desde el fin de la cobertura vigente aunque se cobre antes', () => {
    const coberturaHasta = fecha('2026-11-24T00:00:00Z');
    expect(siguientePeriodo(coberturaHasta, AHORA)).toEqual({
      inicio: coberturaHasta,
      fin: fecha('2026-12-24T00:00:00Z'),
    });
  });

  it('empieza ahora sin cobertura o con cobertura vencida', () => {
    for (const cobertura of [null, fecha('2026-10-01T00:00:00Z'), AHORA]) {
      const periodo = siguientePeriodo(cobertura, AHORA);
      expect(periodo).toEqual({ inicio: AHORA, fin: fecha('2026-12-22T12:00:00Z') });
      expect(periodo.inicio).not.toBe(AHORA);
    }
  });

  it.each([
    ['2027-01-31T14:12:00Z', '2027-02-28T14:12:00Z'],
    ['2028-01-31T14:12:00Z', '2028-02-29T14:12:00Z'],
    ['2026-12-15T14:12:00Z', '2027-01-15T14:12:00Z'],
  ])('conserva la hora y ajusta el fin de mes de %s', (inicio, fin) => {
    expect(siguientePeriodo(null, fecha(inicio)).fin).toEqual(fecha(fin));
  });
});

it('la renovación vence tres días antes del fin de la cobertura', () => {
  expect(fechaDeRenovacion(fecha('2026-11-25T12:00:00Z'))).toEqual(AHORA);
});

it.each([
  ['a las 12:20 p. m., la corrida es la mañana siguiente', '2027-01-26T17:20:35Z', '2027-01-27'],
  ['a las 6:00 a. m., la corrida es ese mismo día', '2027-01-26T11:00:00Z', '2027-01-26'],
  ['a las 7:00 a. m. en punto, la corrida es esa', '2027-01-26T12:00:00Z', '2027-01-26'],
])('si la renovación vence %s', (_caso, renovacion, dia) => {
  expect(corridaQueCobra(fecha(renovacion))).toEqual(fecha(`${dia}T12:00:00Z`));
});

describe('reintentos de cobro', () => {
  it('espera un día después del primer fallo y tres después del segundo', () => {
    expect(despuesDeFallo(1, AHORA)).toEqual({
      tipo: 'REINTENTAR',
      proximoReintento: fecha('2026-11-23T12:00:00Z'),
    });
    expect(despuesDeFallo(2, AHORA)).toEqual({
      tipo: 'REINTENTAR',
      proximoReintento: fecha('2026-11-25T12:00:00Z'),
    });
  });

  it('al tercer fallo pasa a mora sin programar otro intento', () => {
    expect(despuesDeFallo(3, AHORA)).toEqual({ tipo: 'EN_MORA', proximoReintento: null });
  });
});

describe('máquina de estados del cobro', () => {
  const terminales = ['APROBADO', 'RECHAZADO', 'FALLIDO'] as const;

  it('solo permite resolver un cobro pendiente', () => {
    for (const destino of terminales) expect(puedeResolverCobro('PENDIENTE', destino)).toBe(true);
    expect(puedeResolverCobro('PENDIENTE', 'PENDIENTE')).toBe(false);
  });

  it('un cobro resuelto no cambia de estado', () => {
    for (const estado of terminales) {
      for (const destino of ['PENDIENTE', ...terminales] as const) {
        expect(puedeResolverCobro(estado, destino)).toBe(false);
      }
    }
  });
});
