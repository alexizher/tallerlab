import { describe, expect, it } from 'vitest';
import { filtrarPiezas } from './buscar-en-catalogo';
import { datosDePieza } from './proponer-repuesto';

const pieza = {
  ref: '1',
  codigo: '5YP-E2126-00',
  descripcion: 'ASIENTO RESORTE DE VÁLVULA',
  cantidad: 4,
  repuesto: null,
};

describe('catálogo al cotizar', () => {
  it('busca sin importar tildes ni mayúsculas, también por código', () => {
    expect(filtrarPiezas([pieza], 'valvula')).toHaveLength(1);
    expect(filtrarPiezas([pieza], '5yp')).toHaveLength(1);
    expect(filtrarPiezas([pieza], 'cadena')).toHaveLength(0);
  });

  it('sin inventario usa el nombre del catálogo con el código y deja el precio vacío', () => {
    expect(datosDePieza(pieza)).toEqual({
      descripcion: 'Asiento resorte de válvula (5YP-E2126-00)',
      cantidad: '4',
      precio: '',
      repuestoId: null,
    });
  });

  it('con inventario trae nombre, precio y el repuesto', () => {
    const conStock = {
      ...pieza,
      repuesto: {
        id: 'r1',
        nombre: 'Asiento resorte BRS',
        precioVenta: 3500,
        stock: 10,
        vidaKm: null,
        vidaDias: null,
      },
    };
    expect(datosDePieza(conStock)).toMatchObject({
      descripcion: 'Asiento resorte BRS',
      precio: '3500',
      repuestoId: 'r1',
    });
  });
});
