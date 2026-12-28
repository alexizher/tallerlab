import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import { Orden } from '../domain/orden.js';
import {
  type CierreRepositorio,
  type OrdenRepositorio,
  type PagoConsultado,
  VersionDesactualizadaError,
} from '../domain/puertos.js';
import { DevolverSaldo } from './devolver-saldo.js';

const recepcion: UsuarioAutenticado = { id: 'u1', rol: 'RECEPCION', tallerId: 't1' };
const mecanico: UsuarioAutenticado = { id: 'u2', rol: 'MECANICO', tallerId: 't1' };
const admin: UsuarioAutenticado = { id: 'u3', rol: 'ADMIN', tallerId: 't1' };

const pago = (tipo: PagoConsultado['tipo'], valor: number): PagoConsultado => ({
  id: `${tipo}-${valor}`,
  tipo,
  metodo: 'EFECTIVO',
  valor,
  registradoEn: new Date('2026-12-16T15:00:00Z'),
  descripcionPropuesta: null,
});

function armar(opciones: { total?: number | null; pagos?: PagoConsultado[]; orden?: boolean }) {
  const pagos = opciones.pagos ?? [pago('ABONO_RECEPCION', 100000)];
  const guardarDevolucion = vi.fn<CierreRepositorio['guardarDevolucion']>(async (_orden, d) => {
    pagos.push(pago('DEVOLUCION', d.valor));
  });
  const cierre = {
    total: vi.fn(async () => (opciones.total === undefined ? 80000 : opciones.total)),
    pagos: vi.fn(async () => [...pagos]),
    guardarDevolucion,
  } as Pick<CierreRepositorio, 'total' | 'pagos' | 'guardarDevolucion'> as CierreRepositorio;
  const ordenes = {
    cargar: vi.fn(async () =>
      opciones.orden === false
        ? null
        : Orden.desde('o1', { motoId: 'm1', estado: 'PAGADA', version: 4, mecanicoId: null }),
    ),
  } as Pick<OrdenRepositorio, 'cargar'> as OrdenRepositorio;
  return { caso: new DevolverSaldo(ordenes, cierre), guardarDevolucion };
}

describe('DevolverSaldo', () => {
  it('registra la devolución y deja el saldo a favor en cero', async () => {
    const { caso, guardarDevolucion } = armar({});

    const resultado = await caso.ejecutar(recepcion, 'o1', {
      valor: 20000,
      metodo: 'BREB',
      nota: 'Billetera',
    });

    expect(resultado.ok && resultado.value).toMatchObject({ pagado: 80000, aFavor: 0 });
    expect(guardarDevolucion).toHaveBeenCalledWith(expect.anything(), {
      valor: 20000,
      metodo: 'BREB',
      nota: 'Billetera',
      registradoPor: 'u1',
    });
  });

  it('el admin puede devolver y sin nota guarda null', async () => {
    const { caso, guardarDevolucion } = armar({});

    const resultado = await caso.ejecutar(admin, 'o1', { valor: 1000, metodo: 'OTRO' });

    expect(resultado.ok).toBe(true);
    expect(guardarDevolucion.mock.calls[0]?.[1].nota).toBeNull();
  });

  it('un mecánico no puede devolver', async () => {
    const { caso, guardarDevolucion } = armar({});

    const resultado = await caso.ejecutar(mecanico, 'o1', { valor: 1000, metodo: 'EFECTIVO' });

    expect(resultado).toEqual({ ok: false, error: 'PROHIBIDO' });
    expect(guardarDevolucion).not.toHaveBeenCalled();
  });

  it('rechaza un valor que no es positivo', async () => {
    const { caso } = armar({});

    for (const valor of [0, -1, 0.004, Number.NaN]) {
      const resultado = await caso.ejecutar(recepcion, 'o1', { valor, metodo: 'EFECTIVO' });
      expect(resultado).toEqual({ ok: false, error: 'VALOR_INVALIDO' });
    }
  });

  it('no devuelve más de lo que hay a favor', async () => {
    const { caso, guardarDevolucion } = armar({});

    const resultado = await caso.ejecutar(recepcion, 'o1', { valor: 20000.01, metodo: 'EFECTIVO' });

    expect(resultado).toEqual({ ok: false, error: 'SUPERA_SALDO_A_FAVOR' });
    expect(guardarDevolucion).not.toHaveBeenCalled();
  });

  it('sin saldo a favor falla', async () => {
    const { caso } = armar({ pagos: [pago('ABONO_RECEPCION', 50000)] });

    const resultado = await caso.ejecutar(recepcion, 'o1', { valor: 1000, metodo: 'EFECTIVO' });

    expect(resultado).toEqual({ ok: false, error: 'SIN_SALDO_A_FAVOR' });
  });

  it('una orden que no existe devuelve NO_EXISTE', async () => {
    expect(
      await armar({ orden: false }).caso.ejecutar(recepcion, 'o1', {
        valor: 1,
        metodo: 'EFECTIVO',
      }),
    ).toEqual({ ok: false, error: 'NO_EXISTE' });
    expect(
      await armar({ total: null }).caso.ejecutar(recepcion, 'o1', { valor: 1, metodo: 'EFECTIVO' }),
    ).toEqual({ ok: false, error: 'NO_EXISTE' });
  });

  it('si la orden cambió de versión repite con los pagos frescos y falla si ya no alcanza', async () => {
    const { caso, guardarDevolucion } = armar({});
    guardarDevolucion.mockImplementationOnce(async () => {
      // Otra devolución entró justo antes: ya no queda tanto a favor.
      throw new VersionDesactualizadaError();
    });

    const resultado = await caso.ejecutar(recepcion, 'o1', { valor: 20000, metodo: 'EFECTIVO' });

    expect(resultado.ok).toBe(true);
    expect(guardarDevolucion).toHaveBeenCalledTimes(2);
  });

  it('tras tres choques de versión la orden está ocupada', async () => {
    const { caso, guardarDevolucion } = armar({});
    guardarDevolucion.mockRejectedValue(new VersionDesactualizadaError());

    const resultado = await caso.ejecutar(recepcion, 'o1', { valor: 1000, metodo: 'EFECTIVO' });

    expect(resultado).toEqual({ ok: false, error: 'OCUPADO' });
  });
});
