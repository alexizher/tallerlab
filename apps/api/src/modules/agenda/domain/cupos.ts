import type { Horario } from '@tallerlab/contracts';
import { diaSemanaColombia, instanteColombia } from '../../../shared/domain/index.js';

export const PASO_CUPOS_MIN = 30;
/** Un cliente no puede reservar para dentro de menos de una hora. */
export const ANTICIPACION_MINIMA_MIN = 60;

export interface Intervalo {
  readonly inicio: Date;
  readonly fin: Date;
}

export interface Ocupacion extends Intervalo {
  readonly bahiaId: string;
}

const MIN = 60_000;

/**
 * Cupos de un día según el horario. Si el taller fijó turnos, son esas horas; si no,
 * arrancan cada 30 min. Siempre terminan antes del cierre.
 */
export function cuposDelDia(fecha: string, horario: Horario, duracionMin: number): Intervalo[] {
  const dia = horario[diaSemanaColombia(fecha)];
  if (!dia || 'cerrado' in dia) return [];
  const abre = instanteColombia(fecha, dia.abre).getTime();
  const cierra = instanteColombia(fecha, dia.cierra).getTime();
  if (dia.turnos?.length) {
    return [...dia.turnos]
      .sort()
      .map((turno) => instanteColombia(fecha, turno).getTime())
      .filter((t) => t + duracionMin * MIN <= cierra)
      .map((t) => ({ inicio: new Date(t), fin: new Date(t + duracionMin * MIN) }));
  }
  const cupos: Intervalo[] = [];
  for (let t = abre; t + duracionMin * MIN <= cierra; t += PASO_CUPOS_MIN * MIN) {
    cupos.push({ inicio: new Date(t), fin: new Date(t + duracionMin * MIN) });
  }
  return cupos;
}

export function seCruzan(a: Intervalo, b: Intervalo): boolean {
  return a.inicio < b.fin && b.inicio < a.fin;
}

/** Bahías activas sin ninguna ocupación que se cruce con el intervalo. */
export function bahiasLibres(
  intervalo: Intervalo,
  bahias: readonly string[],
  ocupaciones: readonly Ocupacion[],
): string[] {
  return bahias.filter(
    (bahiaId) => !ocupaciones.some((o) => o.bahiaId === bahiaId && seCruzan(o, intervalo)),
  );
}

export function respetaAnticipacion(inicio: Date, ahora: Date): boolean {
  return inicio.getTime() - ahora.getTime() >= ANTICIPACION_MINIMA_MIN * MIN;
}

/** Cupos del día con al menos una bahía libre y suficiente anticipación. */
export function cuposDisponibles(params: {
  fecha: string;
  horario: Horario;
  duracionMin: number;
  bahias: readonly string[];
  ocupaciones: readonly Ocupacion[];
  ahora: Date;
}): Intervalo[] {
  return cuposDelDia(params.fecha, params.horario, params.duracionMin).filter(
    (cupo) =>
      respetaAnticipacion(cupo.inicio, params.ahora) &&
      bahiasLibres(cupo, params.bahias, params.ocupaciones).length > 0,
  );
}

/** El inicio pedido debe coincidir con un cupo del horario de ese día. */
export function esCupoDelHorario(
  inicio: Date,
  fecha: string,
  horario: Horario,
  duracionMin: number,
): boolean {
  return cuposDelDia(fecha, horario, duracionMin).some(
    (c) => c.inicio.getTime() === inicio.getTime(),
  );
}
