const DIA_MS = 86_400_000;

/**
 * Km diario nuevo tras una lectura del odómetro: promedio mitad y mitad con el anterior.
 * Con menos de un día entre lecturas no hay dato útil y se deja como estaba.
 */
export function kmDiarioNuevo(
  anterior: number | null,
  lectura: { readonly km: number; readonly en: Date },
  kmNuevo: number,
  hoy: Date,
): number | null {
  const dias = Math.floor((hoy.getTime() - lectura.en.getTime()) / DIA_MS);
  if (dias < 1 || kmNuevo < lectura.km) return anterior;
  const medido = (kmNuevo - lectura.km) / dias;
  const nuevo = anterior === null ? medido : (anterior + medido) / 2;
  return Math.round(nuevo * 100) / 100;
}
