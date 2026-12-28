import type {
  CambiarCondicionesPrueba,
  CambiarPlanCatalogo,
  CatalogoPanel,
  CatalogoPublico,
  PlanTaller,
} from '@tallerlab/contracts';

export interface CatalogoPlataforma {
  publico(): Promise<CatalogoPublico>;
  /** El catálogo con sus últimos cambios. */
  panel(): Promise<CatalogoPanel>;
  /** Guarda el plan completo y deja en auditoría los valores anteriores y nuevos. */
  guardarPlan(plan: PlanTaller, cambio: CambiarPlanCatalogo, usuarioId: string): Promise<void>;
  guardarPrueba(cambio: CambiarCondicionesPrueba, usuarioId: string): Promise<void>;
}

export const CATALOGO_PLATAFORMA = Symbol('CatalogoPlataforma');
