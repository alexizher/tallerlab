import type { FilaInventario } from '@tallerlab/contracts';
import { planearImportacion } from './importacion.js';

const fila = (n: number, sku: string, cantidad?: number): FilaInventario => ({
  fila: n,
  sku,
  nombre: 'Repuesto',
  precioVenta: 1000,
  ...(cantidad === undefined ? {} : { cantidad }),
});

describe('planearImportacion', () => {
  it('crea los códigos nuevos y lleva los existentes a la cantidad contada', () => {
    const plan = planearImportacion(
      [fila(2, 'NUEVO', 5), fila(3, 'VIEJO', 10), fila(4, 'SIN-CONTEO')],
      new Map([
        ['VIEJO', { id: 'a', stock: 4 }],
        ['SIN-CONTEO', { id: 'b', stock: 7 }],
      ]),
    );
    expect(plan.nuevos.map((f) => f.sku)).toEqual(['NUEVO']);
    expect(plan.actualizados.map((a) => [a.id, a.cambioStock])).toEqual([
      ['a', 6],
      ['b', 0],
    ]);
    expect(plan.errores).toEqual([]);
  });

  it('marca el código repetido dentro del archivo', () => {
    const plan = planearImportacion([fila(2, 'F-1'), fila(5, 'f-1')], new Map());
    expect(plan.errores).toEqual([{ fila: 5, mensaje: 'El código f-1 ya está en la fila 2' }]);
  });
});
