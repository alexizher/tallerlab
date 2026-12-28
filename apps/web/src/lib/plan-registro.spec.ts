import { describe, expect, it } from 'vitest';
import { planDelRegistro, textosDireccion } from './plan-registro';

describe('plan elegido al registrar un taller', () => {
  it('acepta solo los planes que existen', () => {
    expect(planDelRegistro('PRO')).toBe('PRO');
    expect(planDelRegistro('TALLER')).toBe('TALLER');
    expect(planDelRegistro('pro')).toBeNull();
    expect(planDelRegistro(['PRO'])).toBeNull();
    expect(planDelRegistro(undefined)).toBeNull();
  });

  it('con dominio propio presenta el subdominio como dirección de respaldo', () => {
    const pro = textosDireccion(['CAJA_COMPLETA', 'DOMINIO_PROPIO']);
    expect(pro.etiqueta).toBe('Dirección de respaldo en TallerLab');
    expect(pro.dominioPropio).toBe(true);
    expect(pro.ayuda).toContain('tu propio dominio');
  });

  it('sin dominio propio pide la dirección del taller', () => {
    const textos = textosDireccion([]);
    expect(textos.etiqueta).toBe('Dirección de tu taller');
    expect(textos.dominioPropio).toBe(false);
  });
});
