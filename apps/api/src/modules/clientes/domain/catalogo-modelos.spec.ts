import { unirCatalogo } from './catalogo-modelos.js';

const SIN_CONTEO = { otrosCilindrajes: [], frecuencia: 0 };

describe('unirCatalogo', () => {
  it('suma los modelos de las motos registradas y ordena por marca y modelo', () => {
    const resultado = unirCatalogo(
      [
        {
          tipo: 'MOTO',
          marca: 'Kuntur',
          modelo: 'KMAX 155',
          motor: null,
          cilindraje: 155,
          ...SIN_CONTEO,
        },
      ],
      [
        {
          tipo: 'MOTO',
          marca: 'MXT',
          modelo: 'BRS 125',
          motor: null,
          cilindraje: 125,
          ...SIN_CONTEO,
        },
      ],
    );

    expect(resultado.map((m) => `${m.marca} ${m.modelo}`)).toEqual([
      'Kuntur KMAX 155',
      'MXT BRS 125',
    ]);
  });

  it('no repite un modelo escrito distinto; gana el conocido', () => {
    const resultado = unirCatalogo(
      [
        {
          tipo: 'MOTO',
          marca: 'Kuntur',
          modelo: 'KMAX 155',
          motor: null,
          cilindraje: 155,
          ...SIN_CONTEO,
        },
      ],
      [
        {
          tipo: 'MOTO',
          marca: ' kuntur',
          modelo: 'kmax  155 ',
          motor: null,
          cilindraje: 150,
          ...SIN_CONTEO,
        },
      ],
    );

    expect(resultado).toEqual([
      {
        tipo: 'MOTO',
        marca: 'Kuntur',
        modelo: 'KMAX 155',
        motor: null,
        cilindraje: 155,
        ...SIN_CONTEO,
      },
    ]);
  });
});
