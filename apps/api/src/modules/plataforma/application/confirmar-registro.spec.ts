import type { PlanTaller } from '@tallerlab/contracts';
import { Result } from '../../../shared/domain/index.js';
import { RegistroPendiente } from '../domain/registro-pendiente.js';
import { ConfirmarRegistro } from './confirmar-registro.js';

const AHORA = new Date('2026-12-13T12:00:00.000Z');

function armar(dias: number, plan: PlanTaller = 'TALLER') {
  let entradaAlta: { pruebaHasta: Date; plan: PlanTaller } | undefined;
  const datos = {
    id: 'registro-1',
    email: 'ana@example.com',
    hashToken: 'hash-token',
    slug: 'taller-ana',
    nombreTaller: 'Taller Ana',
    nit: null,
    vehiculos: 'MOTOS' as const,
    nombreAdmin: 'Ana',
    whatsapp: null,
    hashPassword: 'hash-clave',
    hashCodigo: 'codigo-firmado',
    intentos: 0,
    expiraEn: new Date(AHORA.getTime() + 60_000),
    creadoEn: AHORA,
    ip: null,
  };
  const caso = new ConfirmarRegistro(
    {
      buscarPorHashToken: () => Promise.resolve(RegistroPendiente.desde(datos)),
      reservarIntento: () => Promise.resolve(true),
    } as never,
    {
      crear: (entrada: { pruebaHasta: Date; plan: PlanTaller }) => {
        entradaAlta = entrada;
        return Promise.resolve(
          Result.ok({ tallerId: 'taller-1', usuarioId: 'usuario-1', claveExistente: false }),
        );
      },
    } as never,
    { urlDe: (slug: string) => `https://${slug}.tallerlab.example` },
    { hashToken: () => 'hash-token', firmarCodigo: () => 'codigo-firmado' } as never,
    { registrar: () => Promise.resolve() } as never,
    { ahora: () => AHORA },
    { condicionesPrueba: () => Promise.resolve({ plan, dias }) },
  );
  return { caso, plan: () => entradaAlta?.plan, pruebaHasta: () => entradaAlta?.pruebaHasta };
}

describe('ConfirmarRegistro', () => {
  it('deja vencer la prueba inmediatamente cuando se configura con cero días', async () => {
    const { caso, pruebaHasta } = armar(0);

    const resultado = await caso.ejecutar({ token: 'token', codigo: '123456' });

    expect(resultado.ok).toBe(true);
    expect(pruebaHasta()?.getTime()).toBe(AHORA.getTime());
  });

  it('usa la duración y el plan de prueba configurados', async () => {
    const { caso, plan, pruebaHasta } = armar(14, 'PRO');

    await caso.ejecutar({ token: 'token', codigo: '123456' });

    expect(pruebaHasta()?.getTime()).toBe(AHORA.getTime() + 14 * 24 * 60 * 60 * 1000);
    expect(plan()).toBe('PRO');
  });
});
