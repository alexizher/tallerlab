import type { ModeloSugerido } from '@tallerlab/contracts';

const clave = (m: ModeloSugerido): string =>
  `${m.tipo}|${m.marca.trim().toLowerCase()}|${m.modelo.trim().toLowerCase().replace(/\s+/g, ' ')}`;

/**
 * Une los modelos conocidos con los de los vehículos que ya registró el taller, sin repetir
 * (sin importar mayúsculas ni espacios). Si se repite, gana el conocido.
 * Así un modelo escrito a mano la primera vez se sugiere la siguiente.
 */
export function unirCatalogo(
  conocidos: readonly ModeloSugerido[],
  registrados: readonly ModeloSugerido[],
): ModeloSugerido[] {
  const vistos = new Map<string, ModeloSugerido>();
  for (const m of [...conocidos, ...registrados]) {
    const limpio = { ...m, marca: m.marca.trim(), modelo: m.modelo.trim() };
    if (limpio.marca && limpio.modelo && !vistos.has(clave(limpio)))
      vistos.set(clave(limpio), limpio);
  }
  return [...vistos.values()].sort(
    (a, b) => a.marca.localeCompare(b.marca, 'es') || a.modelo.localeCompare(b.modelo, 'es'),
  );
}
