import { ETAPAS_ORDEN, type ReporteTiempos, type TiempoEtapa } from '@tallerlab/contracts';

/** Con menos órdenes el promedio depende de un solo caso: ni se marca ni se sugiere nada. */
export const MINIMO_ORDENES = 5;
/** Una orden está demorada cuando pasa de este múltiplo del promedio de su etapa. */
export const VECES_PROMEDIO = 2;

const HORA_MS = 3_600_000;

export interface FilaTiempo {
  readonly etapa: string;
  /** null: el promedio es del taller entero. */
  readonly mecanicoId: string | null;
  readonly mecanico: string | null;
  readonly horasMes: number | null;
  readonly ordenesMes: number;
  readonly horasTotal: number;
  readonly ordenesTotal: number;
}

function etapasDe(filas: readonly FilaTiempo[]): TiempoEtapa[] {
  const porEtapa = new Map(filas.map((f) => [f.etapa, f]));
  return ETAPAS_ORDEN.map((etapa) => {
    const f = porEtapa.get(etapa);
    return {
      etapa,
      mes: f && f.horasMes !== null ? { horas: f.horasMes, ordenes: f.ordenesMes } : null,
      total: f ? { horas: f.horasTotal, ordenes: f.ordenesTotal } : null,
    };
  });
}

export function armarReporte(mes: string, filas: readonly FilaTiempo[]): ReporteTiempos {
  const nombres = new Map(
    filas.flatMap((f) => (f.mecanicoId ? [[f.mecanicoId, f.mecanico ?? 'Mecánico'] as const] : [])),
  );
  return {
    mes,
    taller: etapasDe(filas.filter((f) => f.mecanicoId === null)),
    mecanicos: [...nombres]
      .map(([id, nombre]) => ({
        id,
        nombre,
        etapas: etapasDe(filas.filter((f) => f.mecanicoId === id)),
      }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
  };
}

/** Lo que falta para la entrega según órdenes que ya pasaron por la misma etapa. */
export interface BaseEntrega {
  readonly entro: Date;
  readonly horasHastaLista: number;
  readonly ordenes: number;
}

/** Cuándo estaría lista. null con pocas órdenes, o si ya pasó ese momento. */
export function instanteDeEntrega(base: BaseEntrega | null, ahora: Date): Date | null {
  if (!base || base.ordenes < MINIMO_ORDENES) return null;
  const listo = new Date(base.entro.getTime() + base.horasHastaLista * HORA_MS);
  return listo > ahora ? listo : null;
}
