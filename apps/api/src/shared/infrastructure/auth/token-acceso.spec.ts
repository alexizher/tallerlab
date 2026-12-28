import { SignJWT } from 'jose';
import type { Env } from '../config/env.js';
import { TokenAcceso } from './token-acceso.js';

const secreto = 's'.repeat(32);
const tokens = new TokenAcceso({ JWT_SECRET: secreto } as Env);

describe('TokenAcceso', () => {
  it('firma y verifica el usuario', async () => {
    const token = await tokens.firmar({ id: 'u1', rol: 'MECANICO', tallerId: 't1' });

    await expect(tokens.verificar(token)).resolves.toEqual({
      id: 'u1',
      rol: 'MECANICO',
      tallerId: 't1',
    });
  });

  it('rechaza un token firmado con otra clave', async () => {
    const otro = new TokenAcceso({ JWT_SECRET: 'x'.repeat(32) } as Env);

    await expect(
      tokens.verificar(await otro.firmar({ id: 'u1', rol: 'ADMIN', tallerId: 't1' })),
    ).resolves.toBeNull();
  });

  it('acepta durante su vigencia los tokens con el emisor anterior', async () => {
    const clave = new TextEncoder().encode(secreto);
    const anterior = await new SignJWT({ rol: 'ADMIN', tid: 't1' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('taller-inicial-api')
      .setSubject('u1')
      .setExpirationTime('1m')
      .sign(clave);

    await expect(tokens.verificar(anterior)).resolves.toEqual({
      id: 'u1',
      rol: 'ADMIN',
      tallerId: 't1',
    });
  });

  it('rechaza un token sin taller', async () => {
    const clave = new TextEncoder().encode(secreto);
    const sinTaller = await new SignJWT({ rol: 'ADMIN' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('tallerlab-api')
      .setSubject('u1')
      .setExpirationTime('1m')
      .sign(clave);

    await expect(tokens.verificar(sinTaller)).resolves.toBeNull();
  });

  it('rechaza un rol desconocido o sin sujeto', async () => {
    const clave = new TextEncoder().encode(secreto);
    const base = () =>
      new SignJWT({ rol: 'SUPERUSUARIO' })
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuer('tallerlab-api')
        .setExpirationTime('1m');

    await expect(tokens.verificar(await base().setSubject('u1').sign(clave))).resolves.toBeNull();
    await expect(tokens.verificar(await base().sign(clave))).resolves.toBeNull();
    await expect(tokens.verificar('basura')).resolves.toBeNull();
  });
});
