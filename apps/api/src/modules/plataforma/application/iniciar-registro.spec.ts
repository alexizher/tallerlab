import type { RegistroPendienteRepositorio } from '../domain/puertos.js';
import { IniciarRegistro } from './iniciar-registro.js';

const AHORA = new Date('2026-12-20T12:00:00Z');

function armar(enviosPorIp: Record<string, number>) {
  const consultadas: string[] = [];
  const pendientes = {
    purgar: () => Promise.resolve(),
    enviosDeLaIp: (ip: string) => {
      consultadas.push(ip);
      return Promise.resolve(enviosPorIp[ip] ?? 0);
    },
    enviosEnLaVentana: () => Promise.resolve(0),
    enviosDelCorreo: () => Promise.resolve({ ultimoEnvio: null, enLaVentana: 0, vivos: 0 }),
    guardar: () => Promise.resolve(),
  } as unknown as RegistroPendienteRepositorio;
  const caso = new IniciarRegistro(
    { existeSlug: () => Promise.resolve(false) } as never,
    pendientes,
    { hash: () => Promise.resolve('hash') },
    {
      nuevoId: () => 'id',
      nuevoToken: () => 'token',
      hashToken: () => 'h',
      nuevoCodigo: () => '123456',
      firmarCodigo: () => 'f',
    },
    { enviar: () => Promise.resolve() },
    { ahora: () => AHORA },
  );
  return { caso, consultadas };
}

const entrada = {
  nombreTaller: 'Taller',
  slug: 'taller-ip',
  vehiculos: 'MOTOS' as const,
  nombreAdmin: 'Ana',
  email: 'ana@correo.example',
  password: 'una-clave-larga-1',
};

describe('IniciarRegistro, tope por IP', () => {
  it('cuenta la IP normalizada: una IPv4 mapeada suma con su IPv4', async () => {
    const { caso, consultadas } = armar({ '203.0.113.7': 10 });

    const r = await caso.ejecutar({ ...entrada, ip: '::ffff:203.0.113.7' });

    expect(consultadas).toEqual(['203.0.113.7']);
    expect(r).toMatchObject({ ok: false, error: 'REGISTRO_SATURADO' });
  });

  it('una IP por debajo del tope puede registrar', async () => {
    const { caso } = armar({ '203.0.113.7': 9 });

    const r = await caso.ejecutar({ ...entrada, ip: '::ffff:203.0.113.7' });

    expect(r.ok).toBe(true);
  });
});
