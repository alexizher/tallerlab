import type { Horario } from '@tallerlab/contracts';
import {
  diaSemanaColombia,
  fechaColombia,
  instanteColombia,
} from '../../../shared/domain/hora-colombia.js';
import { cierreFijo } from './dias-cerrados.js';

const DIA_MS = 86_400_000;
/** Un taller cerrado más de un mes no tiene una fecha útil que ofrecer. */
export const MAX_DIAS_BUSQUEDA = 31;

export const sumarDias = (fecha: string, dias: number): string =>
  new Date(Date.parse(fecha) + dias * DIA_MS).toISOString().slice(0, 10);

/** Primer día que el taller atiende desde ese instante. Pasada la hora de cierre, cuenta otro día. */
export function proximoDiaAbierto(
  desde: Date,
  horario: Horario | null,
  bloqueados: ReadonlyMap<string, string>,
): string | null {
  const primera = fechaColombia(desde);
  for (let i = 0; i <= MAX_DIAS_BUSQUEDA; i += 1) {
    const fecha = sumarDias(primera, i);
    if (cierreFijo(fecha) || bloqueados.has(fecha)) continue;
    const dia = horario?.[diaSemanaColombia(fecha)];
    if (dia && 'cerrado' in dia) continue;
    if (i === 0 && dia && desde >= instanteColombia(fecha, dia.cierra)) continue;
    return fecha;
  }
  return null;
}
