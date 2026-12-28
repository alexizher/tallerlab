import {
  estadoCotizacion,
  lineasDeCotizacion,
  totalCotizacion,
  venceCotizacion,
} from './cotizacion.js';

describe('Cotización', () => {
  it('vence exactamente al alcanzar su vigencia y conserva las decisiones tomadas', () => {
    const creada = new Date('2026-12-20T10:00:00Z');
    const vence = venceCotizacion(creada, 1);
    expect(estadoCotizacion('ENVIADA', vence, creada)).toBe('ENVIADA');
    expect(estadoCotizacion('ENVIADA', vence, vence)).toBe('VENCIDA');
    expect(estadoCotizacion('ACEPTADA', vence, vence)).toBe('ACEPTADA');
  });

  it('conserva el precio, la procedencia y las cantidades al preparar la orden', () => {
    const linea = {
      tipo: 'REPUESTO',
      descripcion: 'Aceite',
      cantidad: 1.5,
      precioUnitario: 20000,
      procedencia: 'INVENTARIO',
      repuestoId: 'inventario',
    } as const;
    expect(lineasDeCotizacion([linea])).toEqual([{ ...linea, origen: 'ADICIONAL' }]);
    expect(totalCotizacion([linea])).toBe(30000);
  });
});
