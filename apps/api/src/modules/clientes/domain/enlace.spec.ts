import { tokenEnlaceValido } from './enlace.js';

describe('tokenEnlaceValido', () => {
  it('acepta 32 caracteres base64url', () => {
    expect(tokenEnlaceValido('a'.repeat(30) + '-_')).toBe(true);
  });

  it('rechaza tokens cortos o con caracteres raros', () => {
    for (const malo of ['', 'abc', `${'a'.repeat(31)}/`, 'a'.repeat(33)]) {
      expect(tokenEnlaceValido(malo)).toBe(false);
    }
  });
});
