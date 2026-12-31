import type { FichaTecnica } from '@tallerlab/contracts';
import { FICHAS } from '../fichas/index.js';
import { intervaloKm, piezasDeFicha, piezasDeModelos, planDeFicha } from './piezas-de-ficha.js';

const fuente = { archivo: 'manual.pdf', pagina: 1 };
const deModelo = (modelo: string): FichaTecnica => {
  const ficha = FICHAS.find((f) => f.modelo === modelo);
  if (!ficha) throw new Error(`Sin ficha ${modelo}`);
  return ficha;
};
const pieza = (modelo: string, inicio: string) =>
  piezasDeFicha(deModelo(modelo)).repuestos.find((r) => r.nombre.startsWith(inicio));

describe('cada cuántos km se cambia', () => {
  it('es el salto entre cambios, sin contar la revisión de despegue', () => {
    expect(intervaloKm([500, 3000, 5500, 8000, 10500])).toBe(2500);
  });
  it('no cuenta desde el despegue cuando el filtro va por medio', () => {
    expect(intervaloKm([1000, 6000, 12000])).toBe(6000);
    expect(intervaloKm([1000, 10000, 20000])).toBe(10000);
  });
  it('tampoco lo cuenta cuando después del despegue hay un solo cambio', () => {
    expect(intervaloKm([1000, 24000])).toBe(24000);
    expect(pieza('NRE 300', 'Filtro de aceite')?.vidaKm).toBe(24000);
  });
  it('con un solo cambio usa ese kilometraje', () => {
    expect(intervaloKm([12000])).toBe(12000);
  });
  it('un único cambio al despegue no dice nada', () => {
    expect(intervaloKm([300])).toBeNull();
    expect(intervaloKm([])).toBeNull();
  });
});

describe('piezas que salen de la ficha', () => {
  it('trae referencia, marca y vida de la QTR 125', () => {
    expect(pieza('QTR 125', 'Bujía')).toEqual({
      nombre: 'Bujía CHISPAX D8-DEMO',
      marca: 'CHISPAX',
      nota: null,
      vidaKm: 12500,
    });
    expect(pieza('QTR 125', 'Aceite de motor')).toEqual({
      nombre: 'Aceite de motor SAE 20W50',
      marca: null,
      nota: 'Lleva 1,0 L',
      vidaKm: 2500,
    });
    expect(pieza('QTR 125', 'Filtro de aire')).toMatchObject({ vidaKm: 5000 });
  });

  it('arma los trabajos del plan en una frase y sin repetir', () => {
    const { trabajos } = piezasDeFicha(deModelo('QTR 125'));
    expect(trabajos).toEqual(
      expect.arrayContaining([
        'Cambiar aceite de motor',
        'Verificar y ajustar suspensión delantera',
      ]),
    );
    expect(new Set(trabajos).size).toBe(trabajos.length);
  });

  it('las notas largas del manual no se ofrecen como trabajo', () => {
    expect(piezasDeFicha(deModelo('Centella NS 160 FI')).trabajos).toEqual([]);
  });

  it('si el modelo salió con dos medidas ofrece las dos, y no adivina el kit', () => {
    const nombres = piezasDeFicha(deModelo('MQX 125')).repuestos.map((r) => r.nombre);
    expect(nombres).toEqual(
      expect.arrayContaining(['Llanta delantera 90/90-19', 'Llanta delantera 90/90-21']),
    );
    expect(nombres.filter((n) => /cadena|corona|piñón/i.test(n))).toEqual([]);
  });

  it('si dos manuales dan aceites distintos ofrece los dos con su vida', () => {
    const aceites = piezasDeFicha(deModelo('KTZ 250')).repuestos.filter((r) =>
      r.nombre.startsWith('Aceite de motor'),
    );
    expect(aceites.map((a) => [a.nombre, a.vidaKm])).toEqual([
      ['Aceite de motor SAE 10W40', 5000],
      ['Aceite de motor SAE 20W50', 5000],
    ]);
  });

  it('no confunde DOT 5.1 con DOT 5, que no se puede mezclar', () => {
    const nombres = piezasDeFicha(deModelo('Duque 200')).repuestos.map((r) => r.nombre);
    expect(nombres).toContain('Líquido de frenos DOT 4 o DOT 5.1');
  });

  it('una ficha sin datos no inventa piezas', () => {
    const vacia: FichaTecnica = {
      tipo: 'MOTO',
      marca: 'X',
      modelo: 'Y',
      variantes: [],
      datos: [{ grupo: 'Llantas', nombre: 'Presión delantera', valor: '28 PSI', fuente }],
      torques: [],
      mantenimiento: [{ cadaKm: 3000, tarea: 'Bujía: verificar', fuente }],
    };
    expect(piezasDeFicha(vacia)).toEqual({
      modelo: 'X Y',
      repuestos: [],
      trabajos: ['Verificar bujía'],
      plan: [],
    });
  });

  it('ninguna ficha repite piezas, y todas caben en la descripción', () => {
    for (const ficha of FICHAS) {
      const nombres = piezasDeFicha(ficha).repuestos.map((r) => r.nombre);
      expect(new Set(nombres).size, ficha.modelo).toBe(nombres.length);
      for (const n of nombres) {
        expect(n.length).toBeLessThanOrEqual(120);
        expect(n, ficha.modelo).not.toMatch(/PSI|null|undefined|no da/i);
      }
    }
  });
});

describe('plan de revisiones por kilometraje', () => {
  it('junta los trabajos de cada revisión de la tabla', () => {
    const plan = planDeFicha(deModelo('KTZ 125'));
    expect(plan.map((r) => r.km)).toEqual([1000, 3000, 6000, 9000, 12000, 15000]);
    const seis = plan.find((r) => r.km === 6000)?.trabajos;
    expect(seis).toEqual(expect.arrayContaining(['Cambiar aceite de motor', 'Cambiar bujía']));
    expect(seis).not.toContain('Lubricar rodamientos de dirección');
  });

  it('no inventa revisiones cuando el manual solo dice cada cuántos km', () => {
    for (const modelo of ['Centella NS 200', '300 Travesía', 'BRS 125']) {
      expect(planDeFicha(deModelo(modelo)), modelo).toEqual([]);
    }
  });

  it('también lo arma con las tablas de tres o cuatro columnas', () => {
    const columnas: Record<string, number[]> = {
      'Duque 200': [1000, 7500, 15000],
      'MQX 125': [1000, 3000, 6000, 9000],
      'Alteza 125': [1000, 4000, 8000, 12000],
      NB190R: [1000, 4000, 8000, 12000],
      'Brinco 50': [300, 1000, 3000, 6000, 12000],
    };
    for (const [modelo, km] of Object.entries(columnas)) {
      expect(
        planDeFicha(deModelo(modelo)).map((r) => r.km),
        modelo,
      ).toEqual(km);
    }
  });

  it('lo que se hace cada tantos km sale en las revisiones que siguen, con su intervalo', () => {
    const enLasQueSale = (modelo: string, trabajo: string) =>
      planDeFicha(deModelo(modelo))
        .filter((r) => r.trabajos.includes(trabajo))
        .map((r) => r.km);
    expect(enLasQueSale('Alteza 125', 'Cambiar aceite de motor')).toEqual([1000]);
    expect(enLasQueSale('Alteza 125', 'Cambiar aceite de motor (cada 3.000 km)')).toEqual([
      4000, 8000, 12000,
    ]);
    expect(enLasQueSale('Brinco 50', 'Reemplazar aceite de motor (cada 1.000 km)')).toEqual([
      1000, 3000, 6000, 12000,
    ]);
    expect(enLasQueSale('Brinco 50', 'Reemplazar aceite de transmisión (cada 5.000 km)')).toEqual([
      6000, 12000,
    ]);
  });
});

describe('piezas de los modelos del taller', () => {
  it('junta las repetidas y deja la vida vacía si los modelos no coinciden', () => {
    const piezas = piezasDeModelos([deModelo('KTZ 125'), deModelo('KTZ 250')]);
    const aire = piezas.find((p) => p.nombre === 'Filtro de aire');
    expect(aire).toEqual({
      nombre: 'Filtro de aire',
      modelos: ['Kuntur KTZ 125', 'Kuntur KTZ 250'],
      vidaKm: null,
    });
    expect(piezas[0]?.modelos).toHaveLength(2);
    expect(
      piezasDeModelos([deModelo('KTZ 125')]).find((p) => p.nombre === 'Filtro de aire'),
    ).toMatchObject({ vidaKm: 6000 });
  });
});
