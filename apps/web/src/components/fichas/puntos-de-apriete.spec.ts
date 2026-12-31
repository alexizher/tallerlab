import type { FichaTecnica } from '@tallerlab/contracts';
import { describe, expect, it } from 'vitest';
import { holguraDeCadena, torquesEnLaMoto } from './puntos-de-apriete';

const fuente = { archivo: 'Manual', pagina: 1 };
const dato = (grupo: string, nombre: string, valor: string) => ({ grupo, nombre, valor, fuente });

function ficha(piezas: readonly string[], resto: Partial<FichaTecnica> = {}): FichaTecnica {
  return {
    tipo: 'MOTO',
    marca: 'Nativa',
    modelo: 'NB190R',
    variantes: [],
    datos: [],
    mantenimiento: [],
    torques: piezas.map((pieza) => ({ pieza, valor: '10 N·m', fuente })),
    ...resto,
  };
}
const puntos = (f: FichaTecnica) => torquesEnLaMoto(f).map((p) => p.punto);

describe('torquesEnLaMoto', () => {
  it('ubica las piezas aunque cada manual las nombre distinto', () => {
    const piezas = [
      'Bujía (2 und)',
      'Culata, pernos M8',
      'Eje rueda delantera y tuerca',
      'Tornillo del rotor del magneto (M12)',
      'Perno de drenaje de aceite',
      'Tuerca de la catalina posterior (corona)',
      'Tuerca del eje posterior',
    ];
    expect(puntos(ficha(piezas))).toEqual([
      'bujia',
      'culata',
      'ejeDelantero',
      'volante',
      'drenaje',
      'corona',
      'ejeTrasero',
    ]);
  });

  it('deja solo en la lista las piezas de nombre parecido', () => {
    const parecidas = [
      'Pernos de la tapa de culata',
      'Mofle, tuercas a la culata',
      'Tapón carcasa volante',
      'Tornillo de drenaje del refrigerante',
      'Tuerca corona clutch',
      'Eje de la tijera (basculante)',
    ];
    expect(puntos(ficha(['Bujía', 'Tuerca eje trasero', ...parecidas]))).toEqual([
      'bujia',
      'ejeTrasero',
    ]);
  });

  it('junta en un punto las medidas distintas de la misma pieza', () => {
    const [, culata] = torquesEnLaMoto(ficha(['Bujía', 'Culata, pernos M6', 'Culata, pernos M8']));
    expect(culata?.torques).toHaveLength(2);
  });

  it('no dibuja si solo hay un punto', () => {
    expect(puntos(ficha(['Bujía', 'Tuerca de dirección']))).toEqual([]);
  });

  it('no dibuja scooters ni motores de cilindro acostado', () => {
    const piezas = ['Bujía', 'Tuerca eje trasero'];
    const correa = [dato('Transmisión y cadena', 'Transmisión', 'Correa')];
    const acostado = [dato('Motor', 'Tipo de motor', 'Horizontal, 4 tiempos')];
    expect(puntos(ficha(piezas, { datos: correa }))).toEqual([]);
    expect(puntos(ficha(piezas, { datos: acostado }))).toEqual([]);
    expect(puntos(ficha(piezas, { modelo: 'Onda 110' }))).toEqual([]);
  });
});

describe('holguraDeCadena', () => {
  const datos = [
    dato('Transmisión y cadena', 'Juego de la palanca de embrague', '2 a 3 mm'),
    dato('Transmisión y cadena', 'Holgura vertical de la cadena', '15 - 25 mm'),
  ];
  it('encuentra la holgura de la cadena', () => {
    expect(holguraDeCadena(ficha([], { datos }))?.valor).toBe('15 - 25 mm');
  });
  it('no la dibuja en QRM, que la mide en otro sitio', () => {
    expect(holguraDeCadena(ficha([], { datos, marca: 'QRM' }))).toBeUndefined();
  });
});
