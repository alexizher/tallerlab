import { Orden, totalDe } from './orden.js';
import { OrdenFactory } from './orden-factory.js';

const paquete = {
  nombre: 'Mantenimiento general',
  precioManoObra: 80000,
  repuestos: [{ repuestoId: 'a', nombre: 'Aceite', cantidad: 1, precioVenta: 38000 }],
};

describe('Orden de trabajo', () => {
  it('la fábrica arma mano de obra y repuestos del paquete', () => {
    const lineas = OrdenFactory.lineasDesdePaquete(paquete);

    expect(lineas).toEqual([
      expect.objectContaining({
        tipo: 'MANO_OBRA',
        descripcion: 'Mantenimiento general',
        precioUnitario: 80000,
      }),
      expect.objectContaining({
        tipo: 'REPUESTO',
        repuestoId: 'a',
        cantidad: 1,
        precioUnitario: 38000,
      }),
    ]);
    expect(totalDe(lineas)).toBe(118000);
  });

  it('nace recibida, con su total y el evento OrdenRecibida', () => {
    const orden = Orden.recibir('o1', {
      motoId: 'm1',
      reservaId: 'r1',
      kmIngreso: 12400,
      gasolina: 50,
      fallaReportada: null,
      firmaIngresoKey: 'firma.png',
      lineas: OrdenFactory.lineasDesdePaquete(paquete),
      checklist: [],
    });

    expect(orden.estado).toBe('RECIBIDA');
    expect(orden.recepcion?.total).toBe(118000);
    const [evento] = orden.pullEvents();
    expect(evento).toMatchObject({
      type: 'ordenes.orden_recibida',
      payload: { motoId: 'm1', reservaId: 'r1', kmIngreso: 12400 },
    });
  });
});
