import type { CatalogoPublico } from '@tallerlab/contracts';
import { describe, expect, it } from 'vitest';
import { datosEstructurados, llamadoAProbar, preguntasLanding } from './contenido-landing';

const plan = {
  plan: 'TALLER',
  nombre: 'Taller',
  precioMensualCop: 119_000,
  usuarios: 6,
  bahias: 5,
  whatsappMes: 300,
  funciones: [],
} as const;
const catalogo: CatalogoPublico = {
  planes: [
    { ...plan, plan: 'BASICO', nombre: 'Básico', precioMensualCop: 69_000, funciones: [] },
    { ...plan, funciones: [] },
  ],
  prueba: { plan: 'TALLER', dias: 14 },
};
const sinPrueba: CatalogoPublico = { ...catalogo, prueba: { plan: 'TALLER', dias: 0 } };
const textos = (c: CatalogoPublico | null) => JSON.stringify(preguntasLanding(c));

describe('contenido de la landing', () => {
  it('invita a la prueba con los días y el plan del catálogo', () => {
    expect(llamadoAProbar(catalogo)).toEqual({
      texto: 'Probar 14 días gratis',
      href: '/registro?plan=TALLER',
    });
  });

  it('no ofrece prueba si no hay días o la API no respondió', () => {
    for (const c of [sinPrueba, null]) {
      expect(llamadoAProbar(c)).toEqual({ texto: 'Crear mi taller', href: '/registro' });
      expect(textos(c)).not.toContain('gratis');
    }
    expect(textos(catalogo)).toContain('14 días');
  });

  it('publica el rango de precios y las mismas preguntas que se ven', () => {
    const { '@graph': nodos } = JSON.parse(datosEstructurados(catalogo));
    expect(nodos[1].offers).toMatchObject({
      '@type': 'AggregateOffer',
      priceCurrency: 'COP',
      lowPrice: 69_000,
      highPrice: 119_000,
    });
    expect(nodos[2].mainEntity).toHaveLength(preguntasLanding(catalogo).length);
  });

  it('sin catálogo no inventa precios y no deja cerrar la etiqueta script', () => {
    expect(datosEstructurados(null)).not.toContain('offers');
    const nombre = '</script><script>';
    const hostil = { ...catalogo, planes: [{ ...plan, nombre, funciones: [] }] };
    expect(datosEstructurados(hostil)).not.toContain('<');
  });
});
