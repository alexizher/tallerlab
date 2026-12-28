import type { Env } from './config/env.js';
import { CifradorAesGcm } from './cifrador-aes-gcm.js';

const llave = (byte: number) =>
  ({ ENCRYPTION_KEY: Buffer.alloc(32, byte).toString('base64') }) as Env;

describe('CifradorAesGcm', () => {
  const cifrador = new CifradorAesGcm(llave(7));

  it('cifra y descifra ida y vuelta', () => {
    const cifrado = cifrador.cifrar('1000000001');

    expect(cifrado).not.toContain('1000000001');
    expect(cifrado.startsWith('v1:')).toBe(true);
    expect(cifrador.descifrar(cifrado)).toBe('1000000001');
  });

  it('usa un vector distinto cada vez', () => {
    expect(cifrador.cifrar('+573005550123')).not.toBe(cifrador.cifrar('+573005550123'));
  });

  it('detecta un dato alterado o cifrado con otra llave', () => {
    const cifrado = cifrador.cifrar('1000000001');
    const partes = cifrado.split(':');
    const alterado = [...partes.slice(0, 3), Buffer.from('otro').toString('base64')].join(':');

    expect(() => cifrador.descifrar(alterado)).toThrow();
    expect(() => new CifradorAesGcm(llave(8)).descifrar(cifrado)).toThrow();
  });

  it('la huella del celular no depende del formato ni revela el número', () => {
    const huella = cifrador.huellaTelefono('+57 300 555 0123');

    expect(cifrador.huellaTelefono('573005550123')).toBe(huella);
    expect(cifrador.huellaTelefono('3005550123')).toBe(huella);
    expect(huella).not.toContain('3005550123');
    expect(new CifradorAesGcm(llave(8)).huellaTelefono('3005550123')).not.toBe(huella);
  });

  it('rechaza formatos desconocidos', () => {
    expect(() => cifrador.descifrar('texto-plano')).toThrow('formato desconocido');
  });
});
