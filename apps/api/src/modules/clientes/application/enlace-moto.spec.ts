import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import type { MotoVista } from '../domain/moto.js';
import type { EnlacesMoto, MotoRepositorio } from '../domain/puertos.js';
import { EnlaceMoto } from './enlace-moto.js';
import { ObtenerMoto } from './obtener-moto.js';

const AHORA = new Date('2026-12-16T12:00:00Z');
const DIA_MS = 24 * 60 * 60 * 1000;
const actor: UsuarioAutenticado = { id: 'u1', rol: 'RECEPCION', tallerId: 't1' };

function armar() {
  const guardados: { motoId: string; token: string; venceEn: Date }[] = [];
  const auditoria: string[] = [];
  const enlaces: EnlacesMoto = {
    guardarEnlace: (motoId, token, venceEn) => {
      guardados.push({ motoId, token, venceEn });
      return Promise.resolve();
    },
    vistaPorToken: () => Promise.resolve(null),
  };
  const moto: MotoVista = {
    id: 'm1',
    placa: 'ABC12D',
    clienteId: 'c1',
    propietarioId: 'p1',
    marca: 'Kuntur',
    modelo: 'KMAX',
    anio: null,
    cilindraje: 155,
    kmActual: 1000,
  };
  const noSeUsa = () => Promise.reject(new Error('no se usa'));
  const motos: MotoRepositorio = {
    buscarPorId: (id) => Promise.resolve(id === 'm1' ? moto : null),
    listarPorCliente: noSeUsa,
    existePlaca: noSeUsa,
    buscarPorPlaca: noSeUsa,
    crear: noSeUsa,
    actualizar: noSeUsa,
    tieneHistorial: noSeUsa,
    eliminar: noSeUsa,
    cambiarDueno: noSeUsa,
  };
  const caso = new EnlaceMoto(
    enlaces,
    {
      registrar: (e) => {
        auditoria.push(e.accion);
        return Promise.resolve();
      },
    },
    { ahora: () => AHORA },
    new ObtenerMoto(motos),
  );
  return { caso, guardados, auditoria };
}

describe('EnlaceMoto.generar', () => {
  it('devuelve un token de 32 caracteres que vence a los 90 días', async () => {
    const { caso, guardados, auditoria } = armar();

    const r = await caso.generar(actor, 'm1');

    expect(r.ok && r.value).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(guardados).toHaveLength(1);
    expect(guardados[0]?.venceEn.getTime()).toBe(AHORA.getTime() + 90 * DIA_MS);
    expect(auditoria).toEqual(['ENLACE_MOTO_GENERADO']);
  });

  it('cada llamada da un token distinto: el anterior queda reemplazado', async () => {
    const { caso, guardados } = armar();

    const a = await caso.generar(actor, 'm1');
    const b = await caso.generar(actor, 'm1');

    expect(a.ok && b.ok && a.value !== b.value).toBe(true);
    expect(guardados).toHaveLength(2);
  });

  it('una moto que no existe no genera nada', async () => {
    const { caso, guardados } = armar();

    const r = await caso.generar(actor, 'otra');

    expect(r.ok).toBe(false);
    expect(guardados).toHaveLength(0);
  });
});
