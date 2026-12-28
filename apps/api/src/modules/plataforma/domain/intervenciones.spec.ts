import { compararValores } from './intervenciones.js';

describe('comparar valores de auditoría', () => {
  it('devuelve solo lo que cambió, con texto legible', () => {
    expect(
      compararValores(
        { nombre: 'Pro', usuarios: 6, funciones: [], exento: false },
        { nombre: 'Pro', usuarios: null, funciones: ['INVENTARIO'], exento: true },
      ),
    ).toEqual([
      { campo: 'usuarios', antes: '6', despues: 'Ilimitado' },
      { campo: 'funciones', antes: 'Ninguna', despues: 'INVENTARIO' },
      { campo: 'exento', antes: 'No', despues: 'Sí' },
    ]);
  });

  it('distingue un límite heredado de uno ilimitado dentro de los ajustes', () => {
    expect(
      compararValores(
        { ajustesPlan: {} },
        { ajustesPlan: { usuarios: null, funciones: { INVENTARIO: false } } },
      ),
    ).toEqual([
      { campo: 'usuarios', antes: null, despues: 'Ilimitado' },
      { campo: 'INVENTARIO', antes: null, despues: 'No' },
    ]);
  });

  it('tolera registros antiguos sin valores', () => {
    expect(compararValores(undefined, null)).toEqual([]);
  });
});
