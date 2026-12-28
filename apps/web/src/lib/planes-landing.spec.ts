import type { PlanPublico } from '@tallerlab/contracts';
import { describe, expect, it } from 'vitest';
import { planesLanding } from './planes-landing';

const plan: PlanPublico = {
  plan: 'TALLER',
  nombre: 'Taller plus',
  precioMensualCop: 125_000,
  usuarios: 1,
  bahias: null,
  whatsappMes: 1000,
  funciones: ['INVENTARIO', 'CAJA_COMPLETA'],
};

describe('planes de la landing', () => {
  it('muestra lo que dice el catálogo, en singular o ilimitado según el tope', () => {
    expect(planesLanding([plan])).toEqual([
      {
        plan: 'TALLER',
        nombre: 'Taller plus',
        precio: 125_000,
        href: '/registro?plan=TALLER',
        detalles: [
          { texto: '1 usuario', incluido: true },
          { texto: 'Bahías ilimitadas', incluido: true },
          {
            texto:
              '1.000 mensajes de WhatsApp al mes, a clientes que te escribieron en las últimas 24 horas',
            incluido: true,
          },
          { texto: 'Inventario y garantías', incluido: true },
          { texto: 'Caja completa', incluido: true },
        ],
      },
    ]);
  });

  it('sin caja completa anuncia la caja en resumen y marca lo que no trae', () => {
    const [basico] = planesLanding([{ ...plan, usuarios: 2, whatsappMes: 0, funciones: [] }]);
    expect(basico?.detalles).toEqual([
      { texto: '2 usuarios', incluido: true },
      { texto: 'Bahías ilimitadas', incluido: true },
      { texto: 'Sin WhatsApp', incluido: false },
      { texto: 'Caja en resumen', incluido: true },
    ]);
  });
});
