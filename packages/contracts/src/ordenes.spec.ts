import { correccionPropuesta, decisionPropuesta, nuevaPropuesta } from './ordenes.js';

const base = { descripcion: 'Ajuste de válvulas', cantidad: 1, precioUnitario: 290000 };

describe('contrato de propuesta', () => {
  it('valida el origen, la marca manual y el precio de un repuesto aportado por el cliente', () => {
    const datos = {
      ...base,
      motivo: 'Pieza entregada en recepción',
      procedencia: 'TRAIDO_POR_CLIENTE',
      marca: 'Chispax',
      precioUnitario: 0,
      vida: { vidaKm: null, vidaTiempo: null, vidaUnidad: 'DIAS' },
    };
    expect(nuevaPropuesta.safeParse(datos).success).toBe(true);
    const { marca: _, ...sinMarca } = datos;
    expect(nuevaPropuesta.safeParse(sinMarca).success).toBe(true);
    expect(nuevaPropuesta.safeParse({ ...sinMarca, procedencia: 'COMPRADO_FUERA' }).success).toBe(
      false,
    );
    for (const cambio of [
      { precioUnitario: 100 },
      { requierePagoAnticipado: true },
      { marca: ' ' },
      { repuestoId: '00000000-0000-4000-8000-000000000001' },
      { procedencia: 'INVENTARIO' },
    ]) {
      expect(nuevaPropuesta.safeParse({ ...datos, ...cambio }).success).toBe(false);
    }
  });
  it('acepta mano de obra sin motivo', () => {
    const r = nuevaPropuesta.safeParse({ ...base, tipo: 'MANO_OBRA', motivo: '' });
    expect(r.success).toBe(true);
    expect(nuevaPropuesta.parse({ ...base, tipo: 'MANO_OBRA' }).motivo).toBe('');
  });

  it('exige motivo para un repuesto', () => {
    expect(nuevaPropuesta.safeParse({ ...base, tipo: 'REPUESTO', motivo: '' }).success).toBe(false);
    expect(
      nuevaPropuesta.safeParse({ ...base, tipo: 'REPUESTO', motivo: 'Pastillas gastadas' }).success,
    ).toBe(true);
  });

  it('valida la corrección completa del admin', () => {
    expect(
      correccionPropuesta.safeParse({
        descripcion: 'Pastillas delanteras',
        cantidad: 2,
        precioUnitario: 35000,
        motivo: 'Las actuales están gastadas',
      }).success,
    ).toBe(true);
    expect(
      correccionPropuesta.safeParse({ descripcion: '', cantidad: 0, precioUnitario: -1 }).success,
    ).toBe(false);
  });

  it('acepta el total que el cliente vio al decidir, sin romper clientes anteriores', () => {
    expect(decisionPropuesta.parse({ aprobar: true, totalVisto: 70000 })).toEqual({
      aprobar: true,
      totalVisto: 70000,
    });
    expect(decisionPropuesta.parse({ aprobar: false })).toEqual({ aprobar: false });
    expect(decisionPropuesta.safeParse({ aprobar: true }).success).toBe(false);
  });
});
