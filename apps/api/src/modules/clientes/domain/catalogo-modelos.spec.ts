import { unirCatalogo } from './catalogo-modelos.js';

describe('unirCatalogo', () => {
  it('suma los modelos de las motos registradas y ordena por marca y modelo', () => {
    const resultado = unirCatalogo(
      [{ tipo: 'MOTO', marca: 'Kuntur', modelo: 'KMAX 155', motor: null, cilindraje: 155 }],
      [{ tipo: 'MOTO', marca: 'MXT', modelo: 'BRS 125', motor: null, cilindraje: 125 }],
    );

    expect(resultado.map((m) => `${m.marca} ${m.modelo}`)).toEqual([
      'Kuntur KMAX 155',
      'MXT BRS 125',
    ]);
  });

  it('no repite un modelo escrito distinto; gana el conocido', () => {
    const resultado = unirCatalogo(
      [{ tipo: 'MOTO', marca: 'Kuntur', modelo: 'KMAX 155', motor: null, cilindraje: 155 }],
      [{ tipo: 'MOTO', marca: ' kuntur', modelo: 'kmax  155 ', motor: null, cilindraje: 150 }],
    );

    expect(resultado).toEqual([
      { tipo: 'MOTO', marca: 'Kuntur', modelo: 'KMAX 155', motor: null, cilindraje: 155 },
    ]);
  });
});
