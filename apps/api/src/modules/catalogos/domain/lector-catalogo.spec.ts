import {
  datosDelArchivo,
  leerCatalogo,
  limpiarSistema,
  normalizarCodigo,
  parecidoModelo,
} from './lector-catalogo.js';

describe('leerCatalogo', () => {
  it('formato Kuntur: lámina con título en dos idiomas y la descripción en inglés debajo', () => {
    const texto = [
      'FIG.   3 VALVULA                           VALVE',
      'REF.    CODIGO Nº       DESCRIPCION                        OBSERVACIONES',
      ' 1 1S7–E2111–00     VALVULA DE ADMISION              2',
      '                    VALVE, INTAKE',
      ' 2 93306–906Y0      .COJINETE                        1',
    ].join('\n');

    expect(leerCatalogo(texto)).toEqual([
      {
        sistema: 'VALVULA',
        ref: '1',
        codigo: '1S7-E2111-00',
        descripcion: 'VALVULA DE ADMISION',
        cantidad: 2,
      },
      { sistema: 'VALVULA', ref: '2', codigo: '93306-906Y0', descripcion: 'COJINETE', cantidad: 1 },
    ]);
  });

  it('formato QRM y Rodar: la fila de títulos de columna no cambia el sistema', () => {
    const texto = [
      'FIGURA N° 1: CARCASAS (1/ 2)',
      '      FIG.     PARTE        DESCRIPCIÓN        CANT. OBSERVACIONES',
      '       1     90130022000 Conector                         1   Hasta Modelo 2018',
    ].join('\n');

    expect(leerCatalogo(texto)).toEqual([
      {
        sistema: 'CARCASAS',
        ref: '1',
        codigo: '90130022000',
        descripcion: 'Conector',
        cantidad: 1,
      },
    ]);
  });

  it('formato MXT: lámina con código E-7 y columna EAN', () => {
    const texto = [
      'VOLANTE   E-7',
      '   E7-1   19510-F6A-0102   7701023502306   Ventilador ANA125 Rp            1',
    ].join('\n');

    expect(leerCatalogo(texto)).toEqual([
      {
        sistema: 'VOLANTE',
        ref: 'E7-1',
        codigo: '19510-F6A-0102',
        descripcion: 'Ventilador ANA125 Rp',
        cantidad: 1,
      },
    ]);
  });

  it('ignora filas antes de la primera lámina', () => {
    expect(leerCatalogo(' 1 1S7–E2111–00     VALVULA DE ADMISION              2')).toEqual([]);
  });
});

describe('ayudas del catálogo', () => {
  it('limpia el sistema', () => {
    expect(limpiarSistema('TRANSMISIÓN (1/ 2)')).toBe('TRANSMISIÓN');
    expect(limpiarSistema('ARBOL DE LEVAS & CADENA          CAMSHAFT & CHAIN')).toBe(
      'ARBOL DE LEVAS & CADENA',
    );
  });

  it('normaliza el código para cruzarlo con el inventario', () => {
    expect(normalizarCodigo('1S7–E2111-00')).toBe(normalizarCodigo('1s7e211100'));
  });

  it('saca marca y modelo del archivo', () => {
    expect(datosDelArchivo('KUNTUR', 'KUNTUR KTZ150 MANUAL PARTES 2019.pdf')).toEqual({
      marca: 'Kuntur',
      modelo: 'KTZ150 2019',
    });
    expect(datosDelArchivo('VICUNI', 'Manual partes MQX200.pdf')).toEqual({
      marca: 'Vicuna',
      modelo: 'MQX200',
    });
  });

  it('compara el modelo de la moto con el del catálogo', () => {
    expect(parecidoModelo('KTZ 150', 'KTZ150 2019')).toBe(2);
    expect(parecidoModelo('KTZ 125', 'KTZ150 2019')).toBe(1);
    expect(parecidoModelo('KMAX 155', 'KTZ150 2019')).toBe(0);
  });
});
