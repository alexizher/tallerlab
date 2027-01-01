import type { ReciboOrden } from '@tallerlab/contracts';
import {
  type AlmacenArchivos,
  Result,
  type UsuarioAutenticado,
} from '../../../shared/domain/index.js';
import type { EnlacesDeOrdenes, OrdenRepositorio } from '../domain/puertos.js';
import { ConsultarOrden } from './consultar-orden.js';
import { ConsultarRecibo } from './consultar-recibo.js';

const recibo: ReciboOrden = {
  taller: {
    nombre: 'Taller Prueba',
    nit: null,
    razonSocial: null,
    direccion: null,
    whatsapp: null,
  },
  ordenNumero: 7,
  entregadaEn: '2026-12-01T15:00:00.000Z',
  placa: 'ABC12D',
  marca: 'Kuntur',
  modelo: 'KMAX',
  kmIngreso: 12400,
  lineas: [],
  total: 0,
  pagos: [],
  entregadoPor: null,
  repuestos: [],
  regresos: [],
};

const actor: UsuarioAutenticado = { id: 'u1', rol: 'ADMIN', tallerId: 't1' };
const dueno: UsuarioAutenticado = { id: 'dueno', rol: 'CLIENTE', tallerId: 't1' };
const ajeno: UsuarioAutenticado = { id: 'otro', rol: 'CLIENTE', tallerId: 't1' };

type FilaResumen = NonNullable<Awaited<ReturnType<OrdenRepositorio['resumen']>>>;

function fila(estado: FilaResumen['estado']): FilaResumen {
  return {
    id: 'o1',
    numero: 7,
    estado,
    version: 3,
    mecanico: null,
    mecanicoId: null,
    propietarioId: 'dueno',
    historial: [],
    tieneComprobante: false,
    pago: null,
    entregadaEn: null,
    encuesta: null,
    motoId: 'm1',
    placa: 'ABC12D',
    kmIngreso: 12400,
    gasolina: 50,
    motor: null,
    fallaReportada: null,
    total: 0,
    creadaEn: '2026-12-01T12:00:00.000Z',
    lineas: [],
    checklist: [],
  };
}

const ordenes = (estado: FilaResumen['estado'] | null): OrdenRepositorio => ({
  guardarNueva: vi.fn(),
  resumen: vi.fn(async () => (estado ? fila(estado) : null)),
  cargar: vi.fn(),
  guardarCambios: vi.fn(),
  abiertas: vi.fn(),
  entregadas: vi.fn(),
  archivo: vi.fn(),
  guardarEncuesta: vi.fn(),
  mecanicos: vi.fn(),
});

const almacen: AlmacenArchivos = { guardar: vi.fn(), leer: vi.fn(), borrar: vi.fn() };

function armar(estado: FilaResumen['estado'] | null) {
  const armado = vi.fn(async () => recibo);
  const ordenPorNumero = vi.fn<EnlacesDeOrdenes['ordenPorNumero']>();
  const repositorioOrdenes = ordenes(estado);
  const caso = new ConsultarRecibo(
    { armar: armado },
    { motoPorToken: vi.fn(), ordenPorNumero },
    new ConsultarOrden(repositorioOrdenes, almacen),
  );
  return { caso, armado, ordenPorNumero, repositorioOrdenes };
}

describe('ConsultarRecibo', () => {
  it('entrega el recibo de una orden entregada al personal y al dueño', async () => {
    const { caso } = armar('ENTREGADA');
    expect(await caso.paraUsuario(actor, 'o1')).toEqual(Result.ok(recibo));
    expect(await caso.paraUsuario(dueno, 'o1')).toEqual(Result.ok(recibo));
  });

  it('no hay recibo mientras la orden no está entregada', async () => {
    for (const estado of ['PAGADA', 'LISTA_PARA_ENTREGA', 'CANCELADA'] as const) {
      const { caso, armado } = armar(estado);
      expect(await caso.paraUsuario(actor, 'o1')).toEqual(Result.fail('NO_EXISTE'));
      expect(armado).not.toHaveBeenCalled();
    }
  });

  it('otro cliente no ve el recibo', async () => {
    const { caso, armado } = armar('ENTREGADA');
    expect(await caso.paraUsuario(ajeno, 'o1')).toEqual(Result.fail('PROHIBIDO'));
    expect(armado).not.toHaveBeenCalled();
  });

  it('una orden que no existe no tiene recibo', async () => {
    const { caso } = armar(null);
    expect(await caso.paraUsuario(actor, 'o1')).toEqual(Result.fail('NO_EXISTE'));
  });

  it('por enlace entrega el recibo al dueño de la moto', async () => {
    const { caso, ordenPorNumero, repositorioOrdenes } = armar('ENTREGADA');
    ordenPorNumero.mockResolvedValue({ propietarioId: 'dueno', tallerId: 't1', ordenId: 'o1' });
    expect(await caso.porEnlace('token', 7)).toEqual(Result.ok(recibo));
    expect(repositorioOrdenes.resumen).toHaveBeenCalledWith('o1');
  });

  it('por enlace, una orden que no es de esa moto no existe', async () => {
    const { caso, ordenPorNumero, repositorioOrdenes } = armar('ENTREGADA');
    ordenPorNumero.mockResolvedValue(null);
    expect(await caso.porEnlace('token', 99)).toEqual(Result.fail('NO_EXISTE'));
    expect(repositorioOrdenes.resumen).not.toHaveBeenCalled();
  });

  it('por enlace, una orden sin entregar no tiene recibo', async () => {
    const { caso, ordenPorNumero } = armar('EN_REPARACION');
    ordenPorNumero.mockResolvedValue({ propietarioId: 'dueno', tallerId: 't1', ordenId: 'o1' });
    expect(await caso.porEnlace('token', 7)).toEqual(Result.fail('NO_EXISTE'));
  });
});
