import type { GarantiaMoto } from '@tallerlab/contracts';

export interface RepuestoConGarantia {
  readonly id: string;
  readonly nombre: string;
  readonly placa: string;
  readonly instaladoEn: Date;
  readonly garantiaHasta: string | null;
  readonly reemplazadoEn: Date | null;
}

export interface GarantiaVigente {
  readonly repuestoInstaladoId: string;
  readonly repuesto: string;
  readonly placa: string;
  readonly hasta: string;
  readonly diasRestantes: number;
}

const DIA_MS = 86_400_000;

const diaUtc = (fecha: string): number => Date.parse(`${fecha}T00:00:00Z`);

/** Vigente hasta el último día inclusive, salvo que el repuesto ya se haya reemplazado. */
export function garantiasVigentes(
  repuestos: readonly RepuestoConGarantia[],
  hoy: string,
): GarantiaVigente[] {
  return repuestos.flatMap((r) => {
    if (!r.garantiaHasta || r.reemplazadoEn) return [];
    const diasRestantes = (diaUtc(r.garantiaHasta) - diaUtc(hoy)) / DIA_MS;
    if (diasRestantes < 0) return [];
    return [
      {
        repuestoInstaladoId: r.id,
        repuesto: r.nombre,
        placa: r.placa,
        hasta: r.garantiaHasta,
        diasRestantes,
      },
    ];
  });
}

/** Días que cubre el trabajo (mano de obra) desde la entrega de la moto. */
export const DIAS_GARANTIA_TRABAJO = 30;

export interface TrabajoEntregado {
  readonly ordenNumero: number;
  /** Día de la entrega en Colombia, AAAA-MM-DD. */
  readonly entregadaEl: string;
  readonly trabajos: readonly string[];
}

const sumarDias = (fecha: string, dias: number): string =>
  new Date(diaUtc(fecha) + dias * DIA_MS).toISOString().slice(0, 10);

/** Garantías vigentes de una moto, las que vencen primero arriba. */
export function garantiasDeLaMoto(
  repuestos: readonly (RepuestoConGarantia & { ordenNumero: number })[],
  entregas: readonly TrabajoEntregado[],
  hoy: string,
): GarantiaMoto[] {
  const numeros = new Map(repuestos.map((r) => [r.id, r.ordenNumero]));
  const deRepuestos = garantiasVigentes(repuestos, hoy).map((g): GarantiaMoto => ({
    tipo: 'REPUESTO',
    descripcion: g.repuesto,
    ordenNumero: numeros.get(g.repuestoInstaladoId) ?? null,
    hasta: g.hasta,
    diasRestantes: g.diasRestantes,
  }));
  const deTrabajos = entregas.flatMap((e) => {
    const hasta = sumarDias(e.entregadaEl, DIAS_GARANTIA_TRABAJO);
    const diasRestantes = (diaUtc(hasta) - diaUtc(hoy)) / DIA_MS;
    if (diasRestantes < 0) return [];
    return e.trabajos.map((descripcion): GarantiaMoto => ({
      tipo: 'TRABAJO',
      descripcion,
      ordenNumero: e.ordenNumero,
      hasta,
      diasRestantes,
    }));
  });
  return [...deRepuestos, ...deTrabajos].sort(
    (a, b) => a.diasRestantes - b.diasRestantes || a.descripcion.localeCompare(b.descripcion),
  );
}
