import {
  confirmarRegistroTaller,
  formatoSlugValido,
  registroTaller,
  sugerirSlug,
} from './plataforma.js';

describe('slug de taller', () => {
  it.each([
    ['Taller Los Andes', 'taller-los-andes'],
    ['  Motos & Más  ', 'motos-mas'],
    ['Mecánica Ñandú 24/7', 'mecanica-nandu-24-7'],
    ['---', ''],
  ])('sugiere "%s" como "%s"', (nombre, slug) => {
    expect(sugerirSlug(nombre)).toBe(slug);
  });

  it('una sugerencia reservada se distingue con un sufijo', () => {
    expect(sugerirSlug('Admin')).toBe('admin-taller');
  });

  it('corta la sugerencia a 40 caracteres sin dejar un guion al final', () => {
    const slug = sugerirSlug('a'.repeat(39) + ' bcd');
    expect(slug.length).toBeLessThanOrEqual(40);
    expect(slug.endsWith('-')).toBe(false);
  });

  it('valida el formato igual que el CHECK de la base', () => {
    expect(formatoSlugValido('taller-demo')).toBe(true);
    expect(formatoSlugValido('a')).toBe(true);
    expect(formatoSlugValido('mi-taller-2')).toBe(true);
    expect(formatoSlugValido('-mi')).toBe(false);
    expect(formatoSlugValido('mi-')).toBe(false);
    expect(formatoSlugValido('Mi')).toBe(false);
    expect(formatoSlugValido('mi_taller')).toBe(false);
    expect(formatoSlugValido('a'.repeat(64))).toBe(false);
  });
});

const registro = {
  nombreTaller: 'Taller Prueba',
  slug: 'taller-prueba',
  nombreAdmin: 'Ana Pérez',
  email: 'ana@correo.example',
  password: 'una-clave-larga-1',
};

describe('contrato del registro de taller', () => {
  it('acepta un registro completo y el NIT es opcional', () => {
    expect(registroTaller.safeParse(registro).success).toBe(true);
    expect(registroTaller.safeParse({ ...registro, nit: '900123456-7' }).success).toBe(true);
  });

  it('rechaza slug reservado, slug mal formado y contraseña corta', () => {
    expect(registroTaller.safeParse({ ...registro, slug: 'admin' }).success).toBe(false);
    expect(registroTaller.safeParse({ ...registro, slug: 'Mi Taller' }).success).toBe(false);
    expect(registroTaller.safeParse({ ...registro, password: 'corta' }).success).toBe(false);
  });

  it('confirmar pide el token y un código de 6 dígitos', () => {
    const token = 'a'.repeat(43);
    expect(confirmarRegistroTaller.safeParse({ token, codigo: '123456' }).success).toBe(true);
    expect(confirmarRegistroTaller.safeParse({ token, codigo: '12345' }).success).toBe(false);
    expect(confirmarRegistroTaller.safeParse({ token: 'corto', codigo: '123456' }).success).toBe(
      false,
    );
  });
});
