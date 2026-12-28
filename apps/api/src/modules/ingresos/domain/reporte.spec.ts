import { armarReporte, reporteACsv } from './reporte.js';

const fila = (
  mecanico: string | null,
  paquete: string | null,
  mo: number,
  rep: number,
  c: number,
  estrellas: number | null = null,
  mecanicoEmail = mecanico,
) => ({
  mecanico,
  mecanicoEmail,
  paquete,
  manoObra: mo,
  repuestos: rep,
  costoRepuestos: c,
  estrellas,
});

describe('reporte de ingresos', () => {
  it('suma, agrupa y calcula el margen de repuestos', () => {
    const r = armarReporte('2026-01-01', '2026-01-31', [
      fila('a@t.example', 'Básico', 100, 50.1, 30),
      fila('a@t.example', null, 200, 0.2, 0.1),
      fila(null, 'Básico', 10, 0, 0),
    ]);
    expect(r).toMatchObject({
      ordenes: 3,
      total: 360.3,
      manoObra: 310,
      repuestos: 50.3,
      costoRepuestos: 30.1,
      margenRepuestos: 20.2,
    });
    expect(r.porMecanico).toEqual([
      { nombre: 'a@t.example', ordenes: 2, total: 350.3, calificacion: null, encuestas: 0 },
      { nombre: 'Sin asignar', ordenes: 1, total: 10, calificacion: null, encuestas: 0 },
    ]);
    expect(r.porPaquete.map((g) => g.nombre)).toEqual(['Sin paquete', 'Básico']);
  });

  it('no junta a dos mecánicos que se llaman igual', () => {
    const r = armarReporte('2026-01-01', '2026-01-31', [
      fila('Juan', null, 200, 0, 0, null, 'juan1@t.example'),
      fila('Juan', null, 100, 0, 0, null, 'juan2@t.example'),
      fila('Ana', null, 50, 0, 0, null, 'ana@t.example'),
    ]);
    expect(r.porMecanico.map((g) => [g.nombre, g.total])).toEqual([
      ['Juan (juan1@t.example)', 200],
      ['Juan (juan2@t.example)', 100],
      ['Ana', 50],
    ]);
  });

  it('promedia solo las encuestas respondidas, con un decimal', () => {
    const r = armarReporte('2026-01-01', '2026-01-31', [
      fila('a@t.example', null, 1, 0, 0, 5),
      fila('a@t.example', null, 1, 0, 0, 4),
      fila('a@t.example', null, 1, 0, 0, 4),
      fila('a@t.example', null, 1, 0, 0, null),
    ]);
    expect(r.porMecanico[0]).toMatchObject({ ordenes: 4, calificacion: 4.3, encuestas: 3 });
  });

  it('el CSV trae la calificación por mecánico', () => {
    const csv = reporteACsv(
      armarReporte('2026-01-01', '2026-01-01', [fila('a@t.example', null, 1, 0, 0, 5)]),
    );
    expect(csv).toContain('"Mecánico","a@t.example","1","1","5","1"');
  });

  it('suma la caja por medio de pago', () => {
    const mov = (metodo: 'EFECTIVO' | 'BREB' | 'TARJETA', valor: number) => ({
      registradoEn: new Date('2026-01-10T15:00:00Z'),
      ordenNumero: 1,
      concepto: 'Pago final',
      metodo,
      valor,
      registradoPor: 'a@t.example',
    });
    const r = armarReporte(
      '2026-01-01',
      '2026-01-31',
      [],
      [mov('EFECTIVO', 100000), mov('BREB', 200000), mov('EFECTIVO', 50000), mov('TARJETA', 50000)],
    );
    expect(r.caja.total).toBe(400000);
    expect(r.caja.porMedio).toEqual([
      { metodo: 'BREB', total: 200000 },
      { metodo: 'EFECTIVO', total: 150000 },
      { metodo: 'TARJETA', total: 50000 },
    ]);
    expect(r.caja.movimientos).toHaveLength(4);
    expect(r.caja.movimientos[0]!.registradoEn).toBe('2026-01-10T15:00:00.000Z');
  });

  it('el CSV trae la caja por medio y los movimientos', () => {
    const r = armarReporte(
      '2026-01-01',
      '2026-01-31',
      [],
      [
        {
          registradoEn: new Date('2026-01-10T15:00:00Z'),
          ordenNumero: 7,
          concepto: 'Anticipo de pastillas',
          metodo: 'BREB',
          valor: 50000,
          registradoPor: 'a@t.example',
        },
        {
          registradoEn: new Date('2026-01-11T15:00:00Z'),
          ordenNumero: 7,
          concepto: 'Pago final',
          metodo: 'EFECTIVO',
          valor: 30000,
          registradoPor: '=cmd',
        },
      ],
    );
    const lineas = reporteACsv(r).split('\r\n');
    expect(lineas).toContain('"Caja","BREB","","50000"');
    expect(lineas).toContain('"Caja","EFECTIVO","","30000"');
    expect(lineas).toContain('"Caja","Total","","80000"');
    expect(lineas).toContain('"Movimientos de caja"');
    expect(lineas).toContain('"Fecha","Orden","Concepto","Medio","Valor","Registrado por"');
    expect(lineas).toContain(
      '"2026-01-10T15:00:00.000Z","7","Anticipo de pastillas","BREB","50000","a@t.example"',
    );
    expect(lineas).toContain(
      `"2026-01-11T15:00:00.000Z","7","Pago final","EFECTIVO","30000","'=cmd"`,
    );
  });

  it('una caja sin movimientos queda en cero', () => {
    expect(armarReporte('2026-01-01', '2026-01-01', []).caja).toEqual({
      porMedio: [],
      total: 0,
      movimientos: [],
    });
  });

  it('un rango sin órdenes da ceros', () => {
    expect(armarReporte('2026-01-01', '2026-01-01', [])).toMatchObject({ ordenes: 0, total: 0 });
  });

  it('el CSV escapa comillas y neutraliza fórmulas', () => {
    const csv = reporteACsv(
      armarReporte('2026-01-01', '2026-01-01', [fila(null, '=HYPERLINK("x")', 1, 0, 0)]),
    );
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv.split('\r\n')[0]).toBe(
      '"Sección","Concepto","Órdenes","Valor","Calificación","Encuestas"',
    );
  });
});
