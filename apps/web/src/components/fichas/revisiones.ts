import type { FichaTecnica } from '@tallerlab/contracts';
import { revisionesCercanas } from '@/components/propuestas/plan-de-ficha';
import { porKilometraje } from './agrupar';

type Tarea = FichaTecnica['mantenimiento'][number];

/**
 * El manual trae tabla de revisiones si algún trabajo se repite en varios kilometrajes. Los demás
 * dicen "cada 5.000 km": a una moto con 15.000 le toca también lo de cada 5.000.
 */
export function esTabla(mantenimiento: readonly Tarea[]): boolean {
  return new Set(mantenimiento.map((t) => t.tarea)).size < mantenimiento.length;
}

/** La revisión de la tabla que corresponde al kilometraje; null si el manual da intervalos. */
export function revisionQueToca(mantenimiento: readonly Tarea[], km: number) {
  if (!esTabla(mantenimiento)) return null;
  const revisiones = porKilometraje(mantenimiento);
  const plan = revisiones.map(([cada, tareas]) => ({
    km: cada,
    trabajos: tareas.map((t) => t.tarea),
  }));
  const { actual } = revisionesCercanas(plan, km);
  return revisiones.find(([cada]) => cada === actual?.km) ?? null;
}
