import { leerCsvInventario, leerNumero, PLANTILLA_INVENTARIO } from './importar-inventario.js';

describe('leerNumero', () => {
  it('entiende precios escritos como en Colombia', () => {
    expect(leerNumero('$ 12.500')).toBe(12500);
    expect(leerNumero('12500')).toBe(12500);
    expect(leerNumero('12.500,50')).toBe(12500.5);
    expect(leerNumero('12,500.50')).toBe(12500.5);
    expect(leerNumero('2,5')).toBe(2.5);
    expect(leerNumero('')).toBeUndefined();
    expect(leerNumero('abc')).toBeNaN();
  });
});

describe('leerCsvInventario', () => {
  it('lee la plantilla sin errores', () => {
    const { filas, errores } = leerCsvInventario(PLANTILLA_INVENTARIO);
    expect(errores).toEqual([]);
    expect(filas).toHaveLength(3);
    expect(filas[2]).toMatchObject({ sku: 'ACE-20W50', precioVenta: 28500, costo: 19000 });
  });

  it('acepta comas, comillas, encabezados con tildes y reporta la fila mala', () => {
    const csv = [
      'Código,Descripción,Precio,Existencias',
      '"F-1","Filtro, grande","$ 18.000",4',
      'F-2,Bujía,gratis,1',
      ',,,',
    ].join('\n');
    const { filas, errores } = leerCsvInventario(csv);
    expect(filas).toEqual([
      { fila: 2, sku: 'F-1', nombre: 'Filtro, grande', precioVenta: 18000, cantidad: 4 },
    ]);
    expect(errores).toEqual([{ fila: 3, mensaje: expect.stringContaining('precio de venta') }]);
  });

  it('reporta el código repetido junto con los demás errores', () => {
    const csv = 'codigo;nombre;precio_venta\nF-1;Filtro;100\nf-1;Otro;200\nB-2;Bujía;gratis';
    expect(leerCsvInventario(csv).errores.map((e) => e.fila)).toEqual([3, 4]);
  });

  it('rechaza un archivo sin las columnas obligatorias', () => {
    expect(leerCsvInventario('nombre;cantidad\nFiltro;2').errores[0]?.fila).toBe(1);
  });
});
