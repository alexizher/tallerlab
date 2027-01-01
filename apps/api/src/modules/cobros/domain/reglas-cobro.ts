import {
  corridaQueCobra,
  fechaDeRenovacion,
  HORA_COBRO,
} from '../../../shared/domain/estado-taller.js';

const DIA_MS = 24 * 60 * 60 * 1000;
const DIAS_ENTRE_INTENTOS = [1, 3] as const;

export interface PeriodoCobro {
  readonly inicio: Date;
  readonly fin: Date;
}

/** Conserva la hora UTC y ajusta el día al último disponible del mes siguiente. */
export function siguientePeriodo(coberturaHasta: Date | null, ahora: Date): PeriodoCobro {
  const inicio = new Date(coberturaHasta && coberturaHasta > ahora ? coberturaHasta : ahora);
  const fin = new Date(inicio);
  const ultimoDia = new Date(inicio);
  ultimoDia.setUTCMonth(inicio.getUTCMonth() + 2, 0);
  fin.setUTCMonth(inicio.getUTCMonth() + 1, Math.min(inicio.getUTCDate(), ultimoDia.getUTCDate()));
  return { inicio, fin };
}

export { corridaQueCobra, fechaDeRenovacion, HORA_COBRO };

/** La prueba y la cortesía vigentes aplazan el cobro automático. */
export function proximaRenovacion(
  pagadoHasta: Date,
  { pruebaHasta, gratisHasta }: { pruebaHasta: Date | null; gratisHasta: Date | null },
): Date {
  return new Date(
    Math.max(
      fechaDeRenovacion(pagadoHasta).getTime(),
      pruebaHasta?.getTime() ?? 0,
      gratisHasta?.getTime() ?? 0,
    ),
  );
}

type DecisionTrasFallo =
  | { readonly tipo: 'REINTENTAR'; readonly proximoReintento: Date }
  | { readonly tipo: 'EN_MORA'; readonly proximoReintento: null };

/** `intento` cuenta desde 1. Solo se usa para cobros con resultado negativo confirmado. */
export function despuesDeFallo(intento: number, falloEn: Date): DecisionTrasFallo {
  const dias = DIAS_ENTRE_INTENTOS[intento - 1];
  return dias === undefined
    ? { tipo: 'EN_MORA', proximoReintento: null }
    : { tipo: 'REINTENTAR', proximoReintento: new Date(falloEn.getTime() + dias * DIA_MS) };
}

export type EstadoCobro = 'PENDIENTE' | 'APROBADO' | 'RECHAZADO' | 'FALLIDO';

/** Un cobro resuelto queda fijo. Reintentar crea un cobro nuevo. */
export function puedeResolverCobro(actual: EstadoCobro, nuevo: EstadoCobro): boolean {
  return actual === 'PENDIENTE' && nuevo !== 'PENDIENTE';
}
