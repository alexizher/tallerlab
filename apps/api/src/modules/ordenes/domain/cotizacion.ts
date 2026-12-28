import type { EstadoCotizacion, LineaCotizacion } from '@tallerlab/contracts';
import { enlaceVigente } from '../../../shared/domain/index.js';
import { totalDe, type LineaOrden } from './orden.js';

export const MAX_TOTAL_COTIZACION = 9_999_999_999.99;
const DIA_MS = 86_400_000;

export function venceCotizacion(desde: Date, dias: number): Date {
  return new Date(desde.getTime() + dias * DIA_MS);
}

export function estadoCotizacion(
  estado: EstadoCotizacion,
  venceEn: Date,
  ahora: Date,
): EstadoCotizacion {
  return estado === 'ENVIADA' && !enlaceVigente(venceEn, ahora) ? 'VENCIDA' : estado;
}

export function lineasDeCotizacion(lineas: readonly LineaCotizacion[]): LineaOrden[] {
  return lineas.map(({ tipo, descripcion, cantidad, precioUnitario, ...repuesto }) => ({
    tipo,
    descripcion,
    cantidad,
    precioUnitario,
    origen: 'ADICIONAL',
    repuestoId: 'repuestoId' in repuesto ? (repuesto.repuestoId ?? null) : null,
    procedencia: 'procedencia' in repuesto ? repuesto.procedencia : null,
  }));
}

export function totalCotizacion(lineas: readonly LineaCotizacion[]): number {
  return totalDe(lineasDeCotizacion(lineas));
}

export class CotizacionNoConvertibleError extends Error {}
