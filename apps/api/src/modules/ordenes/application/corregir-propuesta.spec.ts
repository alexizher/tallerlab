import { Logger } from '@nestjs/common';
import { CambiarFotosPropuesta, GuardarFotosPropuesta } from './fotos-propuesta.js';
import { Result } from '../../../shared/domain/index.js';
import { CorregirPropuesta } from './corregir-propuesta.js';
import { Orden } from '../domain/orden.js';
import { Propuesta } from '../domain/propuesta.js';
import { AlmacenEnMemoria } from '../../../../test/almacen-memoria.js';
import type { UsuarioAutenticado } from '../../../shared/domain/index.js';
import {
  PropuestaCambiadaError,
  type OrdenRepositorio,
  type PropuestaRepositorio,
  VersionDesactualizadaError,
} from '../domain/puertos.js';

describe('CorregirPropuesta.editar', () => {
  const actor: UsuarioAutenticado = { id: 'm1', rol: 'MECANICO', tallerId: 't1' };
  const cambios = {
    descripcion: 'Pastillas',
    cantidad: 1,
    precioUnitario: 100,
    motivo: 'Gastadas',
  };
  const propuesta = (
    estado: 'PENDIENTE' | 'APROBADA' | 'ESPERANDO_PAGO' = 'PENDIENTE',
    tieneComprobante = false,
  ) =>
    Propuesta.desde({
      id: 'p1',
      ordenId: 'o1',
      tipo: 'REPUESTO',
      repuestoId: null,
      ...cambios,
      cantidad: 2,
      estado,
      requierePagoAnticipado: false,
      tieneComprobante,
    });
  const ordenes = {
    guardarNueva: vi.fn<OrdenRepositorio['guardarNueva']>(),
    resumen: vi.fn<OrdenRepositorio['resumen']>(),
    cargar: vi.fn<OrdenRepositorio['cargar']>(),
    guardarCambios: vi.fn<OrdenRepositorio['guardarCambios']>(),
    abiertas: vi.fn<OrdenRepositorio['abiertas']>(),
    entregadas: vi.fn<OrdenRepositorio['entregadas']>(),
    archivo: vi.fn<OrdenRepositorio['archivo']>(),
    guardarEncuesta: vi.fn<OrdenRepositorio['guardarEncuesta']>(),
    mecanicos: vi.fn<OrdenRepositorio['mecanicos']>(),
  };
  const propuestas = {
    guardarNueva: vi.fn<PropuestaRepositorio['guardarNueva']>(),
    buscar: vi.fn<PropuestaRepositorio['buscar']>(),
    listar: vi.fn<PropuestaRepositorio['listar']>(),
    pendientes: vi.fn<PropuestaRepositorio['pendientes']>(),
    aprobadasDeLaRonda: vi.fn<PropuestaRepositorio['aprobadasDeLaRonda']>(),
    stock: vi.fn<PropuestaRepositorio['stock']>(),
    guardarResolucion: vi.fn<PropuestaRepositorio['guardarResolucion']>(),
    guardarEdicion: vi.fn<PropuestaRepositorio['guardarEdicion']>(),
    reemplazarFotos: vi.fn<PropuestaRepositorio['reemplazarFotos']>(),
    guardarRetiroPendiente: vi.fn<PropuestaRepositorio['guardarRetiroPendiente']>(),
    guardarRetiroAprobada: vi.fn<PropuestaRepositorio['guardarRetiroAprobada']>(),
    claveFoto: vi.fn<PropuestaRepositorio['claveFoto']>(),
    claveComprobante: vi.fn<PropuestaRepositorio['claveComprobante']>(),
    respaldaUnPago: vi.fn<PropuestaRepositorio['respaldaUnPago']>(),
    guardarComprobante: vi.fn<PropuestaRepositorio['guardarComprobante']>(),
    guardarAnticipo: vi.fn<PropuestaRepositorio['guardarAnticipo']>(),
    guardarCancelacion: vi.fn<PropuestaRepositorio['guardarCancelacion']>(),
    guardarPiezaRecibida: vi.fn<PropuestaRepositorio['guardarPiezaRecibida']>(),
  };
  const caso = new CorregirPropuesta(ordenes, propuestas, new AlmacenEnMemoria());
  beforeEach(() => {
    vi.resetAllMocks();
    ordenes.cargar.mockImplementation(async () =>
      Orden.desde('o1', {
        motoId: 'moto',
        estado: 'EN_REPARACION',
        version: 0,
        mecanicoId: actor.id,
      }),
    );
    propuestas.buscar.mockResolvedValue({ propuesta: propuesta(), propietarioId: 'cliente' });
    propuestas.guardarEdicion.mockResolvedValue([]);
  });
  it('permite al asignado, rechaza a otro mecánico y a recepción', async () => {
    expect((await caso.editar(actor, 'p1', cambios)).ok).toBe(true);
    for (const otro of [
      { ...actor, id: 'otro' },
      { ...actor, rol: 'RECEPCION' as const },
    ]) {
      expect(await caso.editar(otro, 'p1', cambios)).toEqual({ ok: false, error: 'PROHIBIDO' });
    }
  });
  it('ajusta la aprobada o la reenvía con evento y otra identidad', async () => {
    propuestas.buscar.mockResolvedValue({
      propuesta: propuesta('APROBADA'),
      propietarioId: 'cliente',
    });
    await caso.editar(actor, 'p1', cambios);
    expect(propuestas.guardarEdicion.mock.calls[0]?.[2].datos.estado).toBe('APROBADA');
    await caso.editar(actor, 'p1', { ...cambios, precioUnitario: 300 });
    const llamada = propuestas.guardarEdicion.mock.calls[1];
    expect(llamada?.[2].datos.estado).toBe('PENDIENTE');
    expect(llamada?.[2].datos.id).not.toBe('p1');
    expect(llamada?.[0].estado).toBe('ESPERANDO_APROBACION');
    expect(llamada?.[0].pullEvents().some((e) => e.type === 'ordenes.repuesto_propuesto')).toBe(
      true,
    );
  });
  it('bloquea el anticipo con comprobante y no escribe', async () => {
    propuestas.buscar.mockResolvedValue({
      propuesta: propuesta('ESPERANDO_PAGO', true),
      propietarioId: 'cliente',
    });
    expect(await caso.editar(actor, 'p1', cambios)).toEqual({
      ok: false,
      error: 'COMPROBANTE_PENDIENTE',
    });
    expect(propuestas.guardarEdicion).not.toHaveBeenCalled();
  });
  it('reintenta una carrera de versión y devuelve ocupado al agotarlas', async () => {
    propuestas.guardarEdicion.mockRejectedValue(new VersionDesactualizadaError());
    expect(await caso.editar(actor, 'p1', cambios)).toEqual({ ok: false, error: 'OCUPADO' });
    expect(propuestas.guardarEdicion).toHaveBeenCalledTimes(3);
  });
  it.each([
    { ...cambios, cantidad: 2, motivo: 'Motivo corregido' },
    { ...cambios, cantidad: 1, precioUnitario: 200 },
  ])('no avisa de anticipo si el total sigue igual: %j', async (edicion) => {
    propuestas.buscar.mockResolvedValue({
      propuesta: propuesta('ESPERANDO_PAGO'),
      propietarioId: 'cliente',
    });
    expect((await caso.editar(actor, 'p1', edicion)).ok).toBe(true);
    expect(propuestas.guardarEdicion.mock.calls[0]?.[0].pullEvents()).toEqual([]);
  });
  it('avisa del anticipo cuando cambia el total', async () => {
    propuestas.buscar.mockResolvedValue({
      propuesta: propuesta('ESPERANDO_PAGO'),
      propietarioId: 'cliente',
    });
    await caso.editar(actor, 'p1', cambios);
    expect(propuestas.guardarEdicion.mock.calls[0]?.[0].pullEvents()).toEqual([
      expect.objectContaining({
        type: 'ordenes.repuesto_propuesto',
        payload: expect.objectContaining({ anticipoRecalculado: true, total: 100 }),
      }),
    ]);
  });

  describe('CambiarFotosPropuesta', () => {
    const almacen = new AlmacenEnMemoria();
    const guardar = new GuardarFotosPropuesta(
      { normalizar: async (bytes) => Result.ok({ bytes, contentType: 'image/webp' }) },
      almacen,
    );
    const fotos = new CambiarFotosPropuesta(ordenes, propuestas, guardar, almacen);
    const archivo = { bytes: Buffer.from('foto'), contentType: 'image/webp' };
    beforeEach(async () => {
      almacen.archivos.clear();
      await almacen.guardar('vieja', archivo);
      propuestas.reemplazarFotos.mockImplementation(async () => {
        expect(almacen.archivos.has('vieja')).toBe(true);
        return ['vieja'];
      });
    });
    it('borra las anteriores solo después de confirmar y conserva las nuevas', async () => {
      expect(await fotos.ejecutar(actor, 'p1', [archivo.bytes])).toEqual({
        ok: true,
        value: undefined,
      });
      expect([...almacen.archivos.keys()]).toEqual(
        propuestas.reemplazarFotos.mock.calls[0]?.[2].map((f) => f.clave),
      );
    });
    it.each([
      new PropuestaCambiadaError(),
      new VersionDesactualizadaError(),
      new Error('falló la transacción'),
    ])('borra las nuevas si falla la transacción: %s', async (error) => {
      propuestas.reemplazarFotos.mockRejectedValue(error);
      const resultado = fotos.ejecutar(actor, 'p1', [archivo.bytes]);
      if (error.constructor === Error) await expect(resultado).rejects.toThrow(error);
      else expect(await resultado).toEqual({ ok: false, error: 'OCUPADO' });
      expect([...almacen.archivos.keys()]).toEqual(['vieja']);
      expect(propuestas.reemplazarFotos).toHaveBeenCalledTimes(
        error instanceof VersionDesactualizadaError ? 3 : 1,
      );
    });
    it('recarga la orden y reintenta sin volver a subir fotos ante una carrera', async () => {
      propuestas.reemplazarFotos.mockRejectedValueOnce(new VersionDesactualizadaError());
      expect((await fotos.ejecutar(actor, 'p1', [archivo.bytes])).ok).toBe(true);
      expect(ordenes.cargar).toHaveBeenCalledTimes(2);
      expect(propuestas.buscar).toHaveBeenCalledTimes(2);
      const llamadas = propuestas.reemplazarFotos.mock.calls;
      expect(llamadas[0]?.[0]).not.toBe(llamadas[1]?.[0]);
      expect(llamadas[0]?.[2]).toEqual(llamadas[1]?.[2]);
      expect(almacen.archivos.size).toBe(1);
    });
    it('conserva las viejas y limpia las nuevas si la orden se cierra al reintentar', async () => {
      propuestas.reemplazarFotos.mockRejectedValueOnce(new VersionDesactualizadaError());
      ordenes.cargar
        .mockResolvedValueOnce(
          Orden.desde('o1', {
            motoId: 'moto',
            estado: 'EN_REPARACION',
            version: 0,
            mecanicoId: actor.id,
          }),
        )
        .mockResolvedValueOnce(
          Orden.desde('o1', {
            motoId: 'moto',
            estado: 'CANCELADA',
            version: 1,
            mecanicoId: actor.id,
          }),
        );
      expect(await fotos.ejecutar(actor, 'p1', [archivo.bytes])).toEqual({
        ok: false,
        error: 'ORDEN_CERRADA',
      });
      expect([...almacen.archivos.keys()]).toEqual(['vieja']);
    });
    it('registra un aviso y continúa si falla un borrado tras confirmar', async () => {
      const aviso = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const borrar = vi.spyOn(almacen, 'borrar').mockRejectedValueOnce(new Error('almacén caído'));
      try {
        expect((await fotos.ejecutar(actor, 'p1', [archivo.bytes])).ok).toBe(true);
        expect(aviso).toHaveBeenCalledWith(expect.stringContaining('vieja'));
      } finally {
        aviso.mockRestore();
        borrar.mockRestore();
      }
    });
  });
});
