import { describe, expect, it } from 'vitest';
import nextConfig, { cabecerasDeSeguridad, REDIRECCIONES } from '../../next.config.js';

describe('cabeceras de Next.js', () => {
  it('envía HSTS en producción', () => {
    const hsts = cabecerasDeSeguridad('production').find(
      (header) => header.key === 'Strict-Transport-Security',
    );

    expect(hsts).toEqual({ key: 'Strict-Transport-Security', value: 'max-age=31536000' });
  });

  it('no fuerza HSTS en desarrollo o pruebas', () => {
    expect(cabecerasDeSeguridad('test')).toEqual([]);
    expect(cabecerasDeSeguridad('development')).toEqual([]);
  });

  it('redirige /suscripcion de forma permanente al panel del taller', async () => {
    expect(REDIRECCIONES).toEqual([
      { source: '/suscripcion', destination: '/taller/suscripcion', permanent: true },
    ]);
    expect(await nextConfig.redirects?.()).toEqual(REDIRECCIONES);
  });
});
