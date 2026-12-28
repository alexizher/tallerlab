import { type EstadoOrden, estadoDesde, type NombreEstado } from './estados-orden.js';
import { Orden } from './orden.js';

type Metodo =
  | 'recibir'
  | 'diagnosticar'
  | 'iniciarReparacion'
  | 'proponerRepuesto'
  | 'resolverAprobacion(con stock)'
  | 'resolverAprobacion(sin stock)'
  | 'enviarAControl'
  | 'devolverAReparacion'
  | 'finalizar'
  | 'registrarPago'
  | 'entregar'
  | 'cancelar';

const llamar: Record<Metodo, (e: EstadoOrden) => ReturnType<EstadoOrden['cancelar']>> = {
  recibir: (e) => e.recibir(),
  diagnosticar: (e) => e.diagnosticar(),
  iniciarReparacion: (e) => e.iniciarReparacion(),
  proponerRepuesto: (e) => e.proponerRepuesto(),
  'resolverAprobacion(con stock)': (e) => e.resolverAprobacion(true),
  'resolverAprobacion(sin stock)': (e) => e.resolverAprobacion(false),
  enviarAControl: (e) => e.enviarAControl(),
  devolverAReparacion: (e) => e.devolverAReparacion(),
  finalizar: (e) => e.finalizar(),
  registrarPago: (e) => e.registrarPago(),
  entregar: (e) => e.entregar(),
  cancelar: (e) => e.cancelar(),
};

/** Transiciones válidas. Todo lo que no está aquí debe rechazarse. */
const VALIDAS: Record<NombreEstado, Partial<Record<Metodo, NombreEstado>>> = {
  RESERVADA: { recibir: 'RECIBIDA', cancelar: 'CANCELADA' },
  RECIBIDA: { diagnosticar: 'EN_DIAGNOSTICO', cancelar: 'CANCELADA' },
  EN_DIAGNOSTICO: {
    iniciarReparacion: 'EN_REPARACION',
    proponerRepuesto: 'ESPERANDO_APROBACION',
    cancelar: 'CANCELADA',
  },
  EN_REPARACION: { proponerRepuesto: 'ESPERANDO_APROBACION', enviarAControl: 'CONTROL_CALIDAD' },
  ESPERANDO_APROBACION: {
    'resolverAprobacion(con stock)': 'EN_REPARACION',
    'resolverAprobacion(sin stock)': 'ESPERANDO_REPUESTO',
  },
  ESPERANDO_REPUESTO: { iniciarReparacion: 'EN_REPARACION' },
  CONTROL_CALIDAD: { devolverAReparacion: 'EN_REPARACION', finalizar: 'LISTA_PARA_ENTREGA' },
  LISTA_PARA_ENTREGA: { registrarPago: 'PAGADA' },
  PAGADA: { entregar: 'ENTREGADA' },
  ENTREGADA: {},
  CANCELADA: {},
};

const casos = (Object.keys(VALIDAS) as NombreEstado[]).flatMap((estado) =>
  (Object.keys(llamar) as Metodo[]).map((metodo) => ({
    estado,
    metodo,
    destino: VALIDAS[estado][metodo] ?? null,
  })),
);

describe('máquina de estados de la orden', () => {
  it.each(casos)('$estado + $metodo → $destino', ({ estado, metodo, destino }) => {
    const resultado = llamar[metodo](estadoDesde(estado));

    if (destino) {
      expect(resultado.ok && resultado.value.nombre).toBe(destino);
    } else {
      expect(resultado).toEqual({ ok: false, error: 'TRANSICION_INVALIDA' });
    }
  });

  it('cada estado expone como acciones manuales solo las que permite', () => {
    expect(estadoDesde('RECIBIDA').acciones()).toEqual(['DIAGNOSTICAR', 'CANCELAR']);
    expect(estadoDesde('CONTROL_CALIDAD').acciones()).toEqual([
      'DEVOLVER_A_REPARACION',
      'FINALIZAR',
    ]);
    expect(estadoDesde('ESPERANDO_APROBACION').acciones()).toEqual([]);
    expect(estadoDesde('ENTREGADA').acciones()).toEqual([]);
  });
});

describe('Orden.ejecutar', () => {
  const mecanico = { id: 'meca', rol: 'MECANICO' as const, tallerId: 't1' };
  const orden = (estado: NombreEstado, mecanicoId: string | null = null) =>
    Orden.desde('o1', { motoId: 'm1', estado, version: 3, mecanicoId });

  it('registra el cambio de estado', () => {
    const o = orden('RECIBIDA', 'meca');

    expect(o.ejecutar('DIAGNOSTICAR', mecanico).ok).toBe(true);
    expect(o.estado).toBe('EN_DIAGNOSTICO');
    expect(o.pullEvents().map((e) => [e.type, e.payload])).toEqual([
      ['ordenes.estado_cambiado', { de: 'RECIBIDA', a: 'EN_DIAGNOSTICO', actorId: 'meca' }],
    ]);
  });

  it('diagnosticar no cambia el mecánico: lo asigna el admin', () => {
    const o = orden('RECIBIDA');
    o.ejecutar('DIAGNOSTICAR', { id: 'admin', rol: 'ADMIN', tallerId: 't1' });
    expect(o.mecanicoId).toBeNull();
  });

  it('al finalizar avisa que la moto está lista', () => {
    const o = orden('CONTROL_CALIDAD');

    o.ejecutar('FINALIZAR', { id: 'r', rol: 'RECEPCION', tallerId: 't1' });

    expect(o.pullEvents().map((e) => e.type)).toEqual([
      'ordenes.estado_cambiado',
      'ordenes.orden_lista',
    ]);
  });

  it('una acción inválida no cambia nada', () => {
    const o = orden('RECIBIDA');

    expect(o.ejecutar('FINALIZAR', mecanico)).toEqual({ ok: false, error: 'TRANSICION_INVALIDA' });
    expect(o.estado).toBe('RECIBIDA');
    expect(o.pullEvents()).toEqual([]);
  });
});

describe('Mecánico de la orden', () => {
  const orden = (estado: NombreEstado, mecanicoId: string | null = null) =>
    Orden.desde('o1', { motoId: 'm1', estado, version: 0, mecanicoId });

  it('el admin asigna, cambia y quita el mecánico', () => {
    const o = orden('RECIBIDA');

    expect(o.asignarMecanico('meca').ok).toBe(true);
    expect(o.mecanicoId).toBe('meca');
    o.asignarMecanico(null);
    expect(o.mecanicoId).toBeNull();
  });

  it('no se asigna en una orden cerrada', () => {
    expect(orden('ENTREGADA').asignarMecanico('meca')).toEqual({
      ok: false,
      error: 'ORDEN_CERRADA',
    });
    expect(orden('CANCELADA').asignarMecanico('meca').ok).toBe(false);
  });

  it('el mecánico solo toca sus órdenes; el resto del personal, todas', () => {
    const o = orden('RECIBIDA', 'meca');

    expect(o.permiteA({ id: 'meca', rol: 'MECANICO' })).toBe(true);
    expect(o.permiteA({ id: 'otro', rol: 'MECANICO' })).toBe(false);
    expect(orden('RECIBIDA').permiteA({ id: 'meca', rol: 'MECANICO' })).toBe(false);
    expect(o.permiteA({ id: 'r', rol: 'RECEPCION' })).toBe(true);
  });
});
