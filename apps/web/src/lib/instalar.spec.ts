import { describe, expect, it } from 'vitest';
import { DIAS_SIN_SUGERIR, formaDeInstalar, formaDesdePerfil } from './instalar';

const AHORA = Date.UTC(2026, 11, 6);
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const base = {
  agente: 'Android Chrome',
  yaInstalada: false,
  hayAvisoDelNavegador: true,
  ahoraNoEn: null,
  ahora: AHORA,
};

describe('formaDeInstalar', () => {
  it('con el aviso del navegador se instala con un toque', () => {
    expect(formaDeInstalar(base)).toBe('directa');
  });
  it('en Safari de iPhone se explica cómo agregarla a inicio', () => {
    expect(formaDeInstalar({ ...base, agente: IPHONE, hayAvisoDelNavegador: false })).toBe(
      'iphone',
    );
  });
  it('en Chrome de iPhone no se sugiere: solo Safari la agrega a inicio', () => {
    const chromeIos = IPHONE.replace('Version/18.0', 'CriOS/131.0');
    expect(formaDeInstalar({ ...base, agente: chromeIos, hayAvisoDelNavegador: false })).toBeNull();
  });
  it('no se sugiere si ya está instalada', () => {
    expect(formaDeInstalar({ ...base, yaInstalada: true })).toBeNull();
  });
  it('después de "Ahora no" espera los días acordados', () => {
    const dia = 24 * 60 * 60 * 1000;
    expect(formaDeInstalar({ ...base, ahoraNoEn: AHORA - 5 * dia })).toBeNull();
    expect(formaDeInstalar({ ...base, ahoraNoEn: AHORA - (DIAS_SIN_SUGERIR + 1) * dia })).toBe(
      'directa',
    );
  });
  it('sin aviso del navegador y fuera de iPhone no se sugiere', () => {
    expect(formaDeInstalar({ ...base, agente: 'Firefox', hayAvisoDelNavegador: false })).toBeNull();
  });
});

describe('instalar desde el perfil', () => {
  it('ignora el aplazamiento de Ahora no en una solicitud explícita', () => {
    expect(formaDesdePerfil({ ...base, ahoraNoEn: AHORA })).toBe('directa');
  });
  it('explica pasos en Firefox y sin prompt; oculta si está instalada', () => {
    expect(
      formaDesdePerfil({ ...base, agente: 'Firefox Windows', hayAvisoDelNavegador: false }),
    ).toBe('manual');
    expect(formaDesdePerfil({ ...base, agente: IPHONE, hayAvisoDelNavegador: false })).toBe(
      'iphone',
    );
    expect(formaDesdePerfil({ ...base, yaInstalada: true })).toBeNull();
  });
});
