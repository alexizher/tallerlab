import { ajustesPlan, condicionesPlan, type PlanPublico, planTaller } from '@tallerlab/contracts';
import {
  aplicarAjustes,
  type AjustesPlan,
  type CondicionesPlan,
  type LimitesPlan,
  type PlanTaller,
  precioMensualDe,
} from '../../domain/plan.js';
import type { PrismaPlataforma } from '../prisma/prisma-plataforma.service.js';

/** El cliente de plataforma o una transacción suya. */
export type LectorCatalogo = Pick<PrismaPlataforma, 'catalogoPlan'>;

/** Los planes en el orden en que se ofrecen. */
export async function leerCatalogo(db: LectorCatalogo): Promise<PlanPublico[]> {
  const filas = await db.catalogoPlan.findMany();
  return planTaller.options.flatMap((plan) => filas.filter((fila) => fila.plan === plan));
}

export function leerPlan(db: LectorCatalogo, plan: PlanTaller): Promise<PlanPublico> {
  return db.catalogoPlan.findUniqueOrThrow({ where: { plan } });
}

function condicionesDe({
  precioMensualCop: _precio,
  ...condiciones
}: PlanPublico): CondicionesPlan {
  return condiciones;
}

interface PlanGuardado {
  readonly plan: PlanTaller;
  readonly planSiguiente?: PlanTaller | null;
}

/** Lo que se cobra al abrir el siguiente periodo, con una copia de lo que incluye. */
export async function terminosDelSiguienteCobro(
  db: LectorCatalogo,
  taller: PlanGuardado & { readonly precioMensualEspecialCop?: number | null },
): Promise<{ plan: PlanTaller; valorCop: number; condiciones: CondicionesPlan }> {
  const datos = await leerPlan(db, taller.planSiguiente ?? taller.plan);
  return {
    plan: datos.plan,
    valorCop: precioMensualDe(taller, datos),
    condiciones: condicionesDe(datos),
  };
}

/** Condiciones guardadas en un cobro o periodo; null si es anterior al catálogo editable. */
export function leerCondiciones(guardadas: unknown): CondicionesPlan | null {
  return guardadas == null ? null : condicionesPlan.parse(guardadas);
}

/**
 * Lo que el taller usa ahora. El periodo pagado manda hasta que termina; sin uno, rige el
 * catálogo vigente con el plan programado, si lo hay.
 */
export function condicionesEnUso(
  taller: PlanGuardado,
  periodoVigente: { readonly condiciones: unknown } | null,
  catalogo: readonly PlanPublico[],
): CondicionesPlan {
  const pagadas = leerCondiciones(periodoVigente?.condiciones);
  if (pagadas) return pagadas;
  const plan = periodoVigente ? taller.plan : (taller.planSiguiente ?? taller.plan);
  const datos = catalogo.find((p) => p.plan === plan);
  if (!datos) throw new Error(`El plan ${plan} no está en el catálogo`);
  return condicionesDe(datos);
}

export function limitesDelTaller(
  enUso: LimitesPlan,
  ajustesGuardados: unknown,
): { efectivos: LimitesPlan; delPlan: LimitesPlan; ajustes: AjustesPlan } {
  const { usuarios, bahias, whatsappMes, funciones } = enUso;
  const delPlan = { usuarios, bahias, whatsappMes, funciones };
  const ajustes = ajustesPlan.parse(ajustesGuardados);
  return { efectivos: aplicarAjustes(delPlan, ajustes), delPlan, ajustes };
}
