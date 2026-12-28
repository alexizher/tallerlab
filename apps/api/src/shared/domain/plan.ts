import type {
  AjustesPlan,
  CondicionesPlan,
  DatosPlan,
  Funcion,
  LimitesPlan,
  PlanTaller,
} from '@tallerlab/contracts';

export type { AjustesPlan, CondicionesPlan, DatosPlan, Funcion, LimitesPlan, PlanTaller };

/** El precio especial del taller manda sobre el del plan. */
export function precioMensualDe(
  taller: { readonly precioMensualEspecialCop?: number | null },
  plan: Pick<DatosPlan, 'precioMensualCop'>,
): number {
  return taller.precioMensualEspecialCop ?? plan.precioMensualCop;
}

/** Límites del plan con los ajustes propios del taller; lo que no está ajustado se hereda. */
export function aplicarAjustes(plan: LimitesPlan, ajustes: AjustesPlan): LimitesPlan {
  const { funciones = {}, ...topes } = ajustes;
  const agregadas = Object.entries(funciones).filter(([, incluida]) => incluida);
  return {
    usuarios: topes.usuarios === undefined ? plan.usuarios : topes.usuarios,
    bahias: topes.bahias === undefined ? plan.bahias : topes.bahias,
    whatsappMes: topes.whatsappMes ?? plan.whatsappMes,
    funciones: [
      ...plan.funciones.filter((funcion) => funciones[funcion] !== false),
      ...agregadas
        .map(([funcion]) => funcion as Funcion)
        .filter((f) => !plan.funciones.includes(f)),
    ],
  };
}

const cabe = (limite: number | null, actuales: number): boolean =>
  limite === null || actuales < limite;

/** `activos` son los usuarios del personal ya activos, sin contar al SUPERADMIN. */
export function puedeActivarUsuario(
  { usuarios }: Pick<LimitesPlan, 'usuarios'>,
  activos: number,
): boolean {
  return cabe(usuarios, activos);
}

export function puedeCrearBahia(
  { bahias }: Pick<LimitesPlan, 'bahias'>,
  actuales: number,
): boolean {
  return cabe(bahias, actuales);
}

export function quedaWhatsapp(
  { whatsappMes }: Pick<LimitesPlan, 'whatsappMes'>,
  enviadosEsteMes: number,
): boolean {
  return enviadosEsteMes < whatsappMes;
}

/** Límites del taller en curso, para los casos de uso que los aplican. */
export interface ConsultaPlan {
  actual(): Promise<LimitesPlan>;
  tiene(funcion: Funcion): Promise<boolean>;
}

export const PLAN_DEL_TALLER = Symbol('ConsultaPlan');
