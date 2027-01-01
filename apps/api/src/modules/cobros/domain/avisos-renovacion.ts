import { fechaColombia } from '../../../shared/domain/hora-colombia.js';
import { diasEntre } from './avisos-suscripcion.js';
import { corridaQueCobra, proximaRenovacion } from './reglas-cobro.js';

export type TipoAvisoRenovacion = 'TARJETA_VENCE' | 'RENOVACION' | 'TERMINA';

export interface AvisoRenovacion {
  readonly tipo: TipoAvisoRenovacion;
  /** Día del cobro automático o, sin él, en que termina la suscripción. */
  readonly fecha: Date;
}

export interface SituacionRenovacion {
  readonly pagadoHasta: Date;
  readonly pruebaHasta: Date | null;
  readonly gratisHasta: Date | null;
  readonly renovacionAutomatica: boolean;
  /** Mes de vencimiento, AAAA-MM; null si no se conoce. */
  readonly tarjetaVence: string | null;
}

/** Tiempo para conseguir otra tarjeta. */
const DIAS_TARJETA = 7;
const DIAS_AVISO = 3;

/** La tarjeta sirve hasta el último día del mes que trae impreso. */
const venceAntesDe = (vence: string, fecha: Date): boolean =>
  vence < fechaColombia(fecha).slice(0, 7);

/**
 * Recordatorio que toca hoy, por día de Colombia. Se mantiene durante toda la ventana para que
 * un envío fallido salga al día siguiente. El día del cobro ya no se avisa.
 */
export function recordatorioQueToca(
  situacion: SituacionRenovacion,
  ahora: Date,
): AvisoRenovacion | null {
  const { pagadoHasta, pruebaHasta, gratisHasta, tarjetaVence } = situacion;
  const faltan = (fecha: Date, maximo: number) => {
    const dias = diasEntre(ahora, fecha);
    return dias >= 1 && dias <= maximo;
  };
  if (!situacion.renovacionAutomatica) {
    // Una prueba o una cortesía más larga mantiene el taller activo.
    const sigueActivo = [pruebaHasta, gratisHasta].some((fecha) => fecha && fecha > pagadoHasta);
    return !sigueActivo && faltan(pagadoHasta, DIAS_AVISO)
      ? { tipo: 'TERMINA', fecha: pagadoHasta }
      : null;
  }
  const fecha = corridaQueCobra(proximaRenovacion(pagadoHasta, { pruebaHasta, gratisHasta }));
  if (tarjetaVence && venceAntesDe(tarjetaVence, fecha)) {
    return faltan(fecha, DIAS_TARJETA) ? { tipo: 'TARJETA_VENCE', fecha } : null;
  }
  return faltan(fecha, DIAS_AVISO) ? { tipo: 'RENOVACION', fecha } : null;
}
