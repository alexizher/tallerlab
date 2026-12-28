import type { VehiculosAtendidos } from '@tallerlab/contracts';

/** Qué vehículos recibe el taller en curso. */
export interface VehiculosTaller {
  atendidos(): Promise<VehiculosAtendidos>;
}
export const VEHICULOS_TALLER = Symbol('VehiculosTaller');
