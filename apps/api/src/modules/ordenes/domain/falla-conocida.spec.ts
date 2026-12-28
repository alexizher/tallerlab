import { modeloNormalizado } from './falla-conocida.js';

describe('modeloNormalizado', () => {
  it('ignora mayúsculas y espacios sobrantes', () => {
    expect(modeloNormalizado({ marca: ' MXT ', modelo: 'BRS  125' })).toEqual({
      marca: 'mxt',
      modelo: 'brs 125',
    });
  });
});
