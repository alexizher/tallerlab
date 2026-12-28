import { celdaCsv } from '../../../shared/domain/celda-csv.js';
import type { CajaIngresos, GrupoIngresos, ReporteIngresos } from '@tallerlab/contracts';

export interface FilaIngreso {
  readonly mecanico: string | null;
  /** Distingue a dos mecánicos que se llaman igual. */
  readonly mecanicoEmail: string | null;
  readonly paquete: string | null;
  readonly manoObra: number;
  readonly repuestos: number;
  readonly costoRepuestos: number;
  /** Estrellas de la encuesta de entrega, si el cliente la respondió. */
  readonly estrellas: number | null;
}

type MetodoPago = CajaIngresos['porMedio'][number]['metodo'];

/** Un pago tal como entró a la caja. */
export interface MovimientoCajaFila {
  readonly registradoEn: Date;
  readonly ordenNumero: number;
  readonly concepto: string;
  readonly metodo: MetodoPago;
  readonly valor: number;
  readonly registradoPor: string;
}

const pesos = (valor: number): number => Math.round(valor * 100) / 100;
const suma = (valores: readonly number[]): number =>
  pesos(valores.reduce((total, v) => total + v, 0));

/** Promedio con un decimal, o null si nadie respondió. */
function promedioEstrellas(filas: readonly FilaIngreso[]): number | null {
  const respondidas = filas.flatMap((f) => (f.estrellas === null ? [] : [f.estrellas]));
  if (respondidas.length === 0) return null;
  const promedio = respondidas.reduce((a, b) => a + b, 0) / respondidas.length;
  return Math.round(promedio * 10) / 10;
}

function agrupar(filas: readonly FilaIngreso[], nombre: (f: FilaIngreso) => string) {
  const grupos = new Map<string, FilaIngreso[]>();
  for (const f of filas) grupos.set(nombre(f), [...(grupos.get(nombre(f)) ?? []), f]);
  return [...grupos]
    .map(([clave, delGrupo]): GrupoIngresos => ({
      nombre: clave,
      ordenes: delGrupo.length,
      total: suma(delGrupo.map((f) => f.manoObra + f.repuestos)),
      calificacion: promedioEstrellas(delGrupo),
      encuestas: delGrupo.filter((f) => f.estrellas !== null).length,
    }))
    .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre));
}

/** El nombre del mecánico, con su correo solo si otro del reporte se llama igual. */
function nombreMecanico(filas: readonly FilaIngreso[]) {
  const correos = new Map<string | null, Set<string | null>>();
  for (const f of filas)
    correos.set(f.mecanico, (correos.get(f.mecanico) ?? new Set()).add(f.mecanicoEmail));
  return ({ mecanico, mecanicoEmail }: FilaIngreso): string => {
    if (mecanico === null) return 'Sin asignar';
    return correos.get(mecanico)!.size > 1 ? `${mecanico} (${mecanicoEmail})` : mecanico;
  };
}

function armarCaja(movimientos: readonly MovimientoCajaFila[]): CajaIngresos {
  const porMetodo = new Map<MetodoPago, number>();
  for (const m of movimientos) porMetodo.set(m.metodo, (porMetodo.get(m.metodo) ?? 0) + m.valor);
  return {
    porMedio: [...porMetodo]
      .map(([metodo, total]) => ({ metodo, total: pesos(total) }))
      .sort((a, b) => b.total - a.total || a.metodo.localeCompare(b.metodo)),
    total: suma(movimientos.map((m) => m.valor)),
    movimientos: movimientos.map((m) => ({ ...m, registradoEn: m.registradoEn.toISOString() })),
  };
}

export function armarReporte(
  desde: string,
  hasta: string,
  filas: readonly FilaIngreso[],
  movimientos: readonly MovimientoCajaFila[] = [],
): ReporteIngresos {
  const manoObra = suma(filas.map((f) => f.manoObra));
  const repuestos = suma(filas.map((f) => f.repuestos));
  const costoRepuestos = suma(filas.map((f) => f.costoRepuestos));
  return {
    desde,
    hasta,
    ordenes: filas.length,
    total: pesos(manoObra + repuestos),
    manoObra,
    repuestos,
    costoRepuestos,
    margenRepuestos: pesos(repuestos - costoRepuestos),
    porMecanico: agrupar(filas, nombreMecanico(filas)),
    porPaquete: agrupar(filas, (f) => f.paquete ?? 'Sin paquete'),
    caja: armarCaja(movimientos),
  };
}

export function reporteACsv(r: ReporteIngresos): string {
  const filas: (string | number)[][] = [
    ['Sección', 'Concepto', 'Órdenes', 'Valor', 'Calificación', 'Encuestas'],
    ['Resumen', 'Total', r.ordenes, r.total],
    ['Resumen', 'Mano de obra', r.ordenes, r.manoObra],
    ['Resumen', 'Repuestos', r.ordenes, r.repuestos],
    ['Resumen', 'Costo de repuestos', r.ordenes, r.costoRepuestos],
    ['Resumen', 'Margen de repuestos', r.ordenes, r.margenRepuestos],
    ...r.porMecanico.map((g) => [
      'Mecánico',
      g.nombre,
      g.ordenes,
      g.total,
      g.calificacion ?? '',
      g.encuestas,
    ]),
    ...r.porPaquete.map((g) => ['Paquete', g.nombre, g.ordenes, g.total]),
    ...r.caja.porMedio.map((m) => ['Caja', m.metodo, '', m.total]),
    ['Caja', 'Total', '', r.caja.total],
    [],
    ['Movimientos de caja'],
    ['Fecha', 'Orden', 'Concepto', 'Medio', 'Valor', 'Registrado por'],
    ...r.caja.movimientos.map((m) => [
      m.registradoEn,
      m.ordenNumero,
      m.concepto,
      m.metodo,
      m.valor,
      m.registradoPor,
    ]),
  ];
  return filas.map((f) => f.map(celdaCsv).join(',')).join('\r\n') + '\r\n';
}
