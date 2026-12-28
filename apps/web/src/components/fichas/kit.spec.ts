import type { KitArrastre } from '@tallerlab/contracts';
import { describe, expect, it } from 'vitest';
import { cadenasReforzadas, cambiosDeRelacion, mencionaKit, textoKit } from './kit';

const kit = (k: Partial<KitArrastre>): KitArrastre => ({
  paso: '428H',
  eslabones: 102,
  pinon: 15,
  corona: 38,
  fuente: null,
  referenciasReforzada: [],
  corregidoPorTaller: false,
  ...k,
});

describe('kit de arrastre', () => {
  it('detecta cuando piden cambiar el kit', () => {
    expect(mencionaKit('Cambio de kit de arrastre')).toBe(true);
    expect(mencionaKit('suena la cadena')).toBe(true);
    expect(mencionaKit('piñon gastado')).toBe(true);
    expect(mencionaKit('cambio de aceite')).toBe(false);
  });

  it('calcula cuánto cambia la velocidad con cada relación', () => {
    const [pinonMas, coronaMenos, pinonMenos] = cambiosDeRelacion(kit({ pinon: 14, corona: 43 }));
    expect(pinonMas).toMatchObject({ pinon: 15, corona: 43, velocidadPct: 7.1 });
    expect(coronaMenos).toMatchObject({ pinon: 14, corona: 41, velocidadPct: 4.9 });
    expect(pinonMenos).toMatchObject({ pinon: 13, corona: 43, velocidadPct: -7.1 });
  });

  it('avisa del largo de cadena cuando cambian varios dientes', () => {
    const [pinonMas, coronaMenos] = cambiosDeRelacion(kit({ pinon: 14, corona: 43 }));
    expect(pinonMas?.aviso).toMatch(/misma cadena sirve/);
    expect(coronaMenos?.aviso).toMatch(/1 eslabón menos/);
  });

  it('sin dientes no hay relaciones que proponer', () => {
    expect(cambiosDeRelacion(kit({ corona: null }))).toEqual([]);
  });

  it('propone la reforzada del mismo paso', () => {
    expect(cadenasReforzadas('428')).toEqual([
      '428H reforzada (eslabón más grueso)',
      '428 con O-ring (sellada)',
    ]);
    expect(cadenasReforzadas('520')).toEqual(['520 con O-ring o X-ring (sellada)']);
    expect(cadenasReforzadas(null)).toEqual([]);
  });

  it('resume el kit saltando lo que no se sabe', () => {
    expect(textoKit(kit({}))).toBe('Cadena 428H x 102 · piñón 15 · corona 38');
    expect(textoKit(kit({ paso: '520', eslabones: null, pinon: 13, corona: 42 }))).toBe(
      'Cadena 520 · piñón 13 · corona 42',
    );
  });
});
