/**
 * Colombia usa UTC-5 todo el año (sin horario de verano). Las fechas viajan
 * en UTC; el horario del taller y lo que ve la gente va en hora local.
 */
const DESFASE_MS = 5 * 60 * 60 * 1000;

/** 'YYYY-MM-DD' + 'HH:MM' en hora de Colombia, como instante UTC. */
export function instanteColombia(fecha: string, hora: string): Date {
  return new Date(`${fecha}T${hora}:00-05:00`);
}

/** Fecha local 'YYYY-MM-DD' de un instante. */
export function fechaColombia(instante: Date): string {
  return new Date(instante.getTime() - DESFASE_MS).toISOString().slice(0, 10);
}

/** Día de la semana local, 0 = domingo. */
export function diaSemanaColombia(fecha: string): number {
  return new Date(`${fecha}T12:00:00Z`).getUTCDay();
}

/** Hora local (0 a 23) de un instante. */
export function horaColombia(instante: Date): number {
  return new Date(instante.getTime() - DESFASE_MS).getUTCHours();
}
