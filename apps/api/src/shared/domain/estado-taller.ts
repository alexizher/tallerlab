import { fechaColombia, instanteColombia } from './hora-colombia.js';

export type EstadoTaller = 'PRUEBA' | 'ACTIVO' | 'SOLO_LECTURA' | 'SUSPENDIDO';

/** Lo que `estadoEfectivo` necesita saber del taller. */
export interface DatosEstadoTaller {
  /** El estado persistido tiene prioridad cuando el taller está suspendido. */
  readonly estado: EstadoTaller;
  readonly pruebaHasta: Date | null;
  readonly exentoCobro: boolean;
  readonly gratisHasta?: Date | null;
  readonly modoAcceso?: 'AUTOMATICO' | 'SOLO_LECTURA' | 'ACTIVO';
}

export function tieneGratuidad(
  taller: Pick<DatosEstadoTaller, 'exentoCobro' | 'gratisHasta'>,
  ahora: Date,
): boolean {
  return taller.exentoCobro || (taller.gratisHasta != null && taller.gratisHasta > ahora);
}

/**
 * Estado con el que se trata al taller ahora. `periodoPagadoHasta` es el fin del periodo
 * pagado vigente, o null si no hay ninguno. Los límites son exclusivos: en el instante
 * exacto en que vence la prueba o el periodo, ya no cuentan.
 */
export function estadoEfectivo(
  taller: DatosEstadoTaller,
  periodoPagadoHasta: Date | null,
  ahora: Date,
): EstadoTaller {
  if (taller.estado === 'SUSPENDIDO') return 'SUSPENDIDO';
  if (taller.modoAcceso === 'SOLO_LECTURA' || taller.modoAcceso === 'ACTIVO')
    return taller.modoAcceso;
  if (tieneGratuidad(taller, ahora)) return 'ACTIVO';
  if (taller.pruebaHasta && ahora < taller.pruebaHasta) return 'PRUEBA';
  if (periodoPagadoHasta && ahora < periodoPagadoHasta) return 'ACTIVO';
  return 'SOLO_LECTURA';
}

/** Con SOLO_LECTURA el taller consulta pero no escribe. */
export const esSoloLectura = (estado: EstadoTaller): boolean => estado === 'SOLO_LECTURA';

/** Fin del periodo pagado vigente de un taller, o null si no tiene ninguno. */
export interface PeriodosPagados {
  vigenteHasta(tallerId: string, ahora: Date): Promise<Date | null>;
}

export const PERIODOS_PAGADOS = Symbol('PeriodosPagados');

/** El primer intento de renovación se programa tres días antes del fin del periodo. */
export function fechaDeRenovacion(coberturaHasta: Date): Date {
  return new Date(coberturaHasta.getTime() - 3 * 86_400_000);
}

/** Hora de Colombia desde la que corre el cobro, una vez al día. */
export const HORA_COBRO = 7;

/** Corrida diaria que hará el cobro: la primera a partir de la fecha de renovación. */
export function corridaQueCobra(renovacion: Date): Date {
  const corrida = instanteColombia(
    fechaColombia(renovacion),
    `${String(HORA_COBRO).padStart(2, '0')}:00`,
  );
  return corrida >= renovacion ? corrida : new Date(corrida.getTime() + 86_400_000);
}
