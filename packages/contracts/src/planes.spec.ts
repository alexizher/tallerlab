import { ajustesPlan, datosPlan } from './planes.js';

const plan = {
  nombre: 'Taller',
  precioMensualCop: 119_000,
  usuarios: 6,
  bahias: null,
  whatsappMes: 0,
  funciones: ['INVENTARIO'],
};

describe('contratos de planes', () => {
  it('acepta un plan completo y rechaza precios, topes y funciones inválidos', () => {
    expect(datosPlan.safeParse(plan).success).toBe(true);
    for (const cambio of [
      { precioMensualCop: 0 },
      { precioMensualCop: 99.5 },
      { usuarios: 0 },
      { whatsappMes: -1 },
      { nombre: ' ' },
      { funciones: ['OTRA'] },
      { funciones: ['INVENTARIO', 'INVENTARIO'] },
    ]) {
      expect(datosPlan.safeParse({ ...plan, ...cambio }).success).toBe(false);
    }
  });

  it('los ajustes son parciales y no aceptan campos desconocidos', () => {
    expect(ajustesPlan.parse({ usuarios: null, funciones: { INVENTARIO: false } })).toEqual({
      usuarios: null,
      funciones: { INVENTARIO: false },
    });
    expect(ajustesPlan.safeParse({}).success).toBe(true);
    expect(ajustesPlan.safeParse({ precioMensualCop: 1 }).success).toBe(false);
  });
});
