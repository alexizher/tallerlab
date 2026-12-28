import { actualizarConfiguracion, enlaceResenas, horario, llaveBreb } from './configuracion.js';

const semana = [
  { dia: 0, cerrado: true as const },
  ...[1, 2, 3, 4, 5].map((dia) => ({ dia, abre: '08:00', cierra: '18:00' })),
  { dia: 6, abre: '08:00', cierra: '13:00' },
];

describe('contratos de configuración', () => {
  it('acepta las llaves Bre-B conocidas y rechaza otras', () => {
    for (const valida of [
      '3005550123',
      '1000000001',
      '@taller42',
      'pagos@taller-ejemplo.example',
    ]) {
      expect(llaveBreb.safeParse(valida).success).toBe(true);
    }
    for (const invalida of ['abc', '@a', '3017', '300 555']) {
      expect(llaveBreb.safeParse(invalida).success).toBe(false);
    }
  });

  it('el enlace de reseñas es https y de Google', () => {
    for (const valido of [
      'https://g.page/r/taller/review',
      'https://maps.app.goo.gl/abc',
      'https://www.google.com/maps/place/taller',
    ]) {
      expect(enlaceResenas.safeParse(valido).success).toBe(true);
    }
    for (const invalido of [
      'http://g.page/r/taller/review',
      'https://g.page.otro.example/review',
      'https://otrogoogle.com/maps',
      'javascript:alert(1)',
    ]) {
      expect(enlaceResenas.safeParse(invalido).success).toBe(false);
    }
  });

  it('exige siete días en orden y cierre después de apertura', () => {
    expect(horario.safeParse(semana).success).toBe(true);
    expect(horario.safeParse(semana.slice(1)).success).toBe(false);
    expect(horario.safeParse([...semana].reverse()).success).toBe(false);
    const alReves = semana.map((d) =>
      d.dia === 1 ? { dia: 1, abre: '18:00', cierra: '08:00' } : d,
    );
    expect(horario.safeParse(alReves).success).toBe(false);
  });

  it('valida el NIT', () => {
    expect(actualizarConfiguracion.safeParse({ nit: '901234567-8' }).success).toBe(true);
    expect(actualizarConfiguracion.safeParse({ nit: 'NIT123' }).success).toBe(false);
  });
});
