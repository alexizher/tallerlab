import { estadoDesde } from './estados-orden.js';
import { Orden } from './orden.js';
import { hayStockPara, Propuesta } from './propuesta.js';

const base = {
  id: 'p1',
  ordenId: 'o1',
  tipo: 'REPUESTO' as const,
  repuestoId: 'r1',
  descripcion: 'Pastillas de freno',
  cantidad: 2,
  precioUnitario: 25000,
  motivo: 'Gastadas por debajo del mínimo',
  requierePagoAnticipado: false,
  tieneComprobante: false,
};

describe('Propuesta', () => {
  it('se decide una sola vez y no muta la original', () => {
    const p = Propuesta.nueva(base);

    const aprobada = p.resolver(true);

    expect(aprobada.ok && aprobada.value.datos.estado).toBe('APROBADA');
    expect(p.datos.estado).toBe('PENDIENTE');
    expect(aprobada.ok && aprobada.value.resolver(false)).toEqual({
      ok: false,
      error: 'YA_RESUELTA',
    });
  });

  it('al aprobarse entra como línea adicional con su total', () => {
    const p = Propuesta.nueva(base);

    expect(p.total).toBe(50000);
    expect(p.comoLinea()).toEqual({
      propuestaId: 'p1',
      tipo: 'REPUESTO',
      repuestoId: 'r1',
      descripcion: 'Pastillas de freno',
      cantidad: 2,
      precioUnitario: 25000,
      origen: 'ADICIONAL',
      procedencia: 'INVENTARIO',
      marca: null,
      vidaDefinida: false,
      vidaKm: null,
      vidaTiempo: null,
      vidaUnidad: 'DIAS',
    });
  });

  it('el admin puede corregir una pendiente, pero la corrección no muta la original', () => {
    const original = Propuesta.nueva(base);
    const corregida = original.corregir({
      descripcion: 'Pastillas delanteras',
      cantidad: 1,
      precioUnitario: 35000,
      motivo: 'Las actuales están gastadas',
    });

    expect(corregida.ok && corregida.value.total).toBe(35000);
    expect(corregida.ok && corregida.value.datos.descripcion).toBe('Pastillas delanteras');
    expect(original.datos.descripcion).toBe('Pastillas de freno');
    expect(
      original.corregir({ descripcion: 'Pastillas', cantidad: 1, precioUnitario: 10, motivo: '' }),
    ).toEqual({ ok: false, error: 'FALTA_MOTIVO' });
    const aprobada = corregida.ok ? corregida.value.resolver(true) : null;
    expect(
      aprobada?.ok &&
        aprobada.value.corregir({
          descripcion: 'Repetida',
          cantidad: 1,
          precioUnitario: 1,
          motivo: 'Ok motivo',
        }),
    ).toEqual({ ok: false, error: 'YA_RESUELTA' });
  });

  it('hay stock solo si cada repuesto aprobado alcanza en inventario', () => {
    const del = (repuestoId: string | null, cantidad: number) =>
      Propuesta.desde({ ...base, repuestoId, cantidad, estado: 'APROBADA' });

    expect(hayStockPara([], new Map())).toBe(true);
    expect(hayStockPara([del('r1', 2)], new Map([['r1', 2]]))).toBe(true);
    expect(hayStockPara([del('r1', 3)], new Map([['r1', 2]]))).toBe(false);
    expect(hayStockPara([del(null, 1)], new Map())).toBe(false);
  });

  describe('pieza que trae el cliente', () => {
    const AHORA = new Date('2026-12-29T15:00:00Z');
    const delCliente = Propuesta.desde({
      ...base,
      repuestoId: null,
      procedencia: 'TRAIDO_POR_CLIENTE',
      precioUnitario: 0,
      estado: 'APROBADA',
    });

    it('la orden la espera hasta que recepción la reciba', () => {
      const recibida = delCliente.recibirPieza('recepcion', AHORA);

      expect(hayStockPara([delCliente], new Map())).toBe(false);
      expect(recibida.ok && hayStockPara([recibida.value], new Map())).toBe(true);
      expect(recibida.ok && recibida.value.datos).toMatchObject({
        piezaEntregadaEn: AHORA,
        piezaRecibidaPor: 'recepcion',
      });
    });

    it('no se recibe dos veces, ni rechazada, ni si no la trae el cliente', () => {
      const recibida = delCliente.recibirPieza('recepcion', AHORA);
      const rechazada = Propuesta.desde({ ...delCliente.datos, estado: 'RECHAZADA' });
      const delTaller = Propuesta.desde({ ...base, estado: 'APROBADA' });

      expect(recibida.ok && recibida.value.recibirPieza('otro', AHORA)).toEqual({
        ok: false,
        error: 'PIEZA_YA_RECIBIDA',
      });
      expect(rechazada.recibirPieza('recepcion', AHORA)).toEqual({
        ok: false,
        error: 'YA_RESUELTA',
      });
      expect(delTaller.recibirPieza('recepcion', AHORA)).toEqual({
        ok: false,
        error: 'NO_LA_TRAE_EL_CLIENTE',
      });
    });
  });

  it('la mano de obra entra como línea de mano de obra y no pide stock', () => {
    const mano = Propuesta.desde({
      ...base,
      tipo: 'MANO_OBRA',
      repuestoId: null,
      descripcion: 'Reparación de motor',
      cantidad: 1,
      precioUnitario: 250000,
      estado: 'APROBADA',
    });

    expect(mano.comoLinea()).toEqual(
      expect.objectContaining({
        propuestaId: 'p1',
        tipo: 'MANO_OBRA',
        repuestoId: null,
        origen: 'ADICIONAL',
      }),
    );
    expect(hayStockPara([mano], new Map())).toBe(true);
  });
});

describe('Propuesta con pago anticipado', () => {
  const conPago = () => Propuesta.nueva({ ...base, requierePagoAnticipado: true });
  const esperando = (tieneComprobante: boolean) =>
    Propuesta.desde({
      ...base,
      requierePagoAnticipado: true,
      tieneComprobante,
      estado: 'ESPERANDO_PAGO',
    });

  it('aprobar con pago anticipado deja la propuesta esperando pago', () => {
    const r = conPago().resolver(true);

    expect(r.ok && r.value.datos.estado).toBe('ESPERANDO_PAGO');
    expect(r.ok && r.value.esperaPago).toBe(true);
  });

  it('rechazar con pago anticipado la deja rechazada', () => {
    const r = conPago().resolver(false);

    expect(r.ok && r.value.datos.estado).toBe('RECHAZADA');
  });

  it('aprobar sin pago anticipado la aprueba como antes', () => {
    const r = Propuesta.nueva(base).resolver(true);

    expect(r.ok && r.value.datos.estado).toBe('APROBADA');
    expect(r.ok && r.value.esperaPago).toBe(false);
  });

  it('una propuesta esperando pago no se vuelve a resolver', () => {
    expect(esperando(false).resolver(true)).toEqual({ ok: false, error: 'YA_RESUELTA' });
  });

  it('confirmar el pago sin comprobante falla', () => {
    expect(esperando(false).confirmarPago()).toEqual({ ok: false, error: 'FALTA_COMPROBANTE' });
  });

  it('confirmar el pago con comprobante la aprueba', () => {
    const r = esperando(true).confirmarPago();

    expect(r.ok && r.value.datos.estado).toBe('APROBADA');
  });

  it('confirmar dos veces falla la segunda', () => {
    const r = esperando(true).confirmarPago();

    expect(r.ok && r.value.confirmarPago()).toEqual({ ok: false, error: 'NO_ESPERA_PAGO' });
  });

  it('cancelar por falta de pago la rechaza', () => {
    const r = esperando(false).cancelarPorFaltaDePago();

    expect(r.ok && r.value.datos.estado).toBe('RECHAZADA');
    expect(Propuesta.nueva(base).cancelarPorFaltaDePago()).toEqual({
      ok: false,
      error: 'NO_ESPERA_PAGO',
    });
  });
});

describe('Orden y propuestas', () => {
  const orden = (estado: Parameters<typeof estadoDesde>[0]) =>
    Orden.desde('o1', { motoId: 'm1', estado, version: 0, mecanicoId: null });

  it('proponer pasa a esperar aprobación, y una segunda propuesta no cambia el estado', () => {
    const o = orden('EN_REPARACION');

    expect(o.proponerRepuesto('meca').ok).toBe(true);
    expect(o.proponerRepuesto('meca').ok).toBe(true);

    expect(o.estado).toBe('ESPERANDO_APROBACION');
    expect(o.pullEvents()).toHaveLength(1);
  });

  it('no se propone en una orden recibida o lista', () => {
    expect(orden('RECIBIDA').proponerRepuesto('meca').ok).toBe(false);
    expect(estadoDesde('LISTA_PARA_ENTREGA').puedeProponer()).toBe(false);
    expect(estadoDesde('ESPERANDO_APROBACION').puedeProponer()).toBe(true);
  });

  it('resuelta la aprobación sigue a reparación o a esperar el repuesto', () => {
    const conStock = orden('ESPERANDO_APROBACION');
    const sinStock = orden('ESPERANDO_APROBACION');

    conStock.resolverAprobacion(true, 'ana');
    sinStock.resolverAprobacion(false, 'ana');

    expect(conStock.estado).toBe('EN_REPARACION');
    expect(sinStock.estado).toBe('ESPERANDO_REPUESTO');
    expect(orden('EN_REPARACION').resolverAprobacion(true, 'ana').ok).toBe(false);
  });
});

describe('Corrección de aprobadas y anticipos', () => {
  const cambios = {
    descripcion: base.descripcion,
    cantidad: 1,
    precioUnitario: 25000,
    motivo: base.motivo,
  };
  it.each([25000, 50000])('ajusta sin decisión si el total queda en %i', (precioUnitario) => {
    const p = Propuesta.desde({ ...base, estado: 'APROBADA' });
    const r = p.ajustarAprobada({ ...cambios, precioUnitario });
    expect(r.ok && r.value.reaprobar).toBe(false);
    expect(p.total).toBe(50000);
  });
  it.each([
    { ...cambios, precioUnitario: 50001 },
    { ...cambios, descripcion: 'Otra pieza' },
  ])('otra pieza o aumento exige aprobación', (datos) => {
    const r = Propuesta.desde({ ...base, estado: 'APROBADA' }).ajustarAprobada(datos);
    expect(r.ok && r.value.reaprobar).toBe(true);
  });
  it('recalcula el anticipo sin comprobante y bloquea con comprobante', () => {
    const p = Propuesta.desde({ ...base, estado: 'ESPERANDO_PAGO' });
    const r = p.corregir(cambios);
    expect(r.ok && r.value.total).toBe(25000);
    expect(r.ok && r.value.esperaPago).toBe(true);
    expect(Propuesta.desde({ ...p.datos, tieneComprobante: true }).corregir(cambios)).toEqual({
      ok: false,
      error: 'COMPROBANTE_PENDIENTE',
    });
  });
});
