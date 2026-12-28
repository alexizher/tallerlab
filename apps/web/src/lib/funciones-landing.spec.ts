import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEMO_PORTADA, DEMOS } from './demos-landing';
import { planesCon } from './funciones-landing';

const plan = (nombre: string, funciones: ('INVENTARIO' | 'CAJA_COMPLETA')[]) => ({
  plan: 'PRO' as const,
  nombre,
  precioMensualCop: 1,
  usuarios: null,
  bahias: null,
  whatsappMes: 0,
  funciones,
});

describe('funciones de la landing', () => {
  const planes = [plan('Básico', []), plan('Taller', ['INVENTARIO']), plan('Pro', ['INVENTARIO'])];

  it('dice qué planes traen una función que no está en todos', () => {
    expect(planesCon(planes, 'INVENTARIO')).toBe('Planes Taller y Pro');
    expect(planesCon([plan('Básico', []), plan('Pro', ['INVENTARIO'])], 'INVENTARIO')).toBe(
      'Plan Pro',
    );
  });

  it('no dice nada si la traen todos, ninguno o no hay catálogo', () => {
    expect(planesCon([plan('Pro', ['INVENTARIO'])], 'INVENTARIO')).toBeNull();
    expect(planesCon(planes, 'CAJA_COMPLETA')).toBeNull();
    expect(planesCon([], 'INVENTARIO')).toBeNull();
  });
});

describe('demos de la landing', () => {
  it.each([DEMO_PORTADA, ...DEMOS])('$archivo tiene video e imagen publicados', ({ archivo }) => {
    for (const extension of ['mp4', 'webp'])
      expect(existsSync(`public/demos/${archivo}.${extension}`)).toBe(true);
  });
});
