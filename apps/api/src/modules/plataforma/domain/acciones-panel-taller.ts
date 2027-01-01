import {
  type AccionPanelTaller,
  type AjustesPlan,
  type EstadoPanelTaller,
  type FichaPanelPlataforma,
  funcionPlan,
  type LimitesPlan,
  type RestriccionPanel,
} from '@tallerlab/contracts';
import { Result } from '../../../shared/domain/result.js';
import { tieneGratuidad, type EstadoTaller } from '../../../shared/domain/estado-taller.js';
import type { PlanTaller } from '../../../shared/domain/plan.js';
import type { ErrorAccionPanel } from './panel-plataforma.js';

const DIA_MS = 86_400_000;
type ModoAcceso = FichaPanelPlataforma['modoAcceso'];

interface DatosTaller {
  readonly estado: EstadoTaller;
  readonly plan: PlanTaller;
  readonly exentoCobro: boolean;
  readonly gratisHasta: Date | null;
  readonly pruebaHasta: Date | null;
  readonly modoAcceso: ModoAcceso;
  readonly coberturaPagada: boolean;
}

type Cambios = {
  estado?: EstadoTaller;
  modoAcceso?: ModoAcceso;
  pruebaHasta?: Date | null;
  exentoCobro?: boolean;
  gratisHasta?: Date | null;
  plan?: PlanTaller;
  planSiguiente?: PlanTaller | null;
  ajustesPlan?: AjustesPlan;
  precioMensualEspecialCop?: number | null;
};

export function prepararAccionPanel(
  taller: DatosTaller,
  accion: AccionPanelTaller,
  ahora: Date,
): Result<Cambios, ErrorAccionPanel> {
  if (taller.estado === 'SUSPENDIDO') return Result.fail('SUSPENDIDO');
  if (accion.tipo === 'CAMBIAR_ACCESO') return Result.ok({ modoAcceso: accion.modo });
  if (accion.tipo === 'CAMBIAR_PRECIO') {
    return Result.ok({ precioMensualEspecialCop: accion.valorCop });
  }
  if (accion.tipo === 'AJUSTAR_LIMITES') return Result.ok({ ajustesPlan: accion.ajustes });
  if (accion.tipo === 'PERSONALIZAR_PLAN') {
    return Result.ok({
      ajustesPlan: ajustesCompletos(accion.limites),
      precioMensualEspecialCop: accion.valorCop,
    });
  }
  if (accion.tipo === 'QUITAR_PERSONALIZADO') {
    return Result.ok({ ajustesPlan: {}, precioMensualEspecialCop: null });
  }
  if (accion.tipo === 'CAMBIAR_PLAN') {
    if (accion.cuando === 'AHORA') return Result.ok({ plan: accion.plan, planSiguiente: null });
    if (!taller.coberturaPagada) return Result.fail('SIN_PERIODO');
    // Elegir el plan que ya tiene cancela el cambio programado.
    return Result.ok({ planSiguiente: accion.plan === taller.plan ? null : accion.plan });
  }
  if (accion.tipo === 'CONCEDER_GRATUIDAD') {
    const hasta = accion.hasta ? new Date(accion.hasta) : null;
    if (hasta && hasta <= ahora) return Result.fail('FECHA_VENCIDA');
    return Result.ok({ exentoCobro: hasta === null, gratisHasta: hasta });
  }
  if (accion.tipo === 'RETIRAR_GRATUIDAD') {
    if (!tieneGratuidad(taller, ahora)) return Result.fail('GRATUIDAD_NO_APLICA');
    return Result.ok({ exentoCobro: false, gratisHasta: null });
  }
  if (tieneGratuidad(taller, ahora)) return Result.fail('PRUEBA_NO_APLICA');
  if (accion.tipo === 'TERMINAR_PRUEBA') {
    if (!taller.pruebaHasta || taller.pruebaHasta <= ahora) return Result.fail('PRUEBA_NO_APLICA');
    return Result.ok({ pruebaHasta: ahora });
  }
  if (taller.coberturaPagada) return Result.fail('PRUEBA_NO_APLICA');
  if (accion.tipo === 'INICIAR_PRUEBA') {
    if (taller.pruebaHasta && taller.pruebaHasta > ahora) return Result.fail('PRUEBA_NO_APLICA');
    return Result.ok({
      plan: accion.plan,
      planSiguiente: null,
      estado: 'PRUEBA',
      modoAcceso: 'AUTOMATICO',
      pruebaHasta: new Date(ahora.getTime() + accion.dias * DIA_MS),
    });
  }
  if (!taller.pruebaHasta) return Result.fail('PRUEBA_NO_APLICA');
  const vigente = taller.pruebaHasta > ahora;
  if (vigente !== (accion.tipo === 'AMPLIAR_PRUEBA')) return Result.fail('PRUEBA_NO_APLICA');
  const desde = vigente ? taller.pruebaHasta : ahora;
  return Result.ok({
    estado: 'PRUEBA',
    pruebaHasta: new Date(desde.getTime() + accion.dias * DIA_MS),
    ...(vigente ? {} : { modoAcceso: 'AUTOMATICO' }),
  });
}

/** Fija cada límite y función, también las que no incluye: así un cambio del plan no lo altera. */
function ajustesCompletos({ funciones, ...topes }: LimitesPlan): AjustesPlan {
  return {
    ...topes,
    funciones: Object.fromEntries(
      funcionPlan.options.map((funcion) => [funcion, funciones.includes(funcion)]),
    ),
  };
}

/** Por qué el taller no puede escribir; null si puede. */
export function restriccionDe(
  estado: EstadoPanelTaller,
  taller: { readonly modoAcceso: ModoAcceso; readonly pruebaHasta: Date | null },
  haPagado: boolean,
): RestriccionPanel | null {
  if (estado === 'SUSPENDIDO' || estado === 'EN_MORA') return estado;
  if (estado !== 'SOLO_LECTURA') return null;
  if (taller.modoAcceso === 'SOLO_LECTURA') return 'FORZADA';
  return taller.pruebaHasta && !haPagado ? 'PRUEBA_VENCIDA' : 'SIN_PAGO';
}
