import type { FichaResumen, FichaTecnica } from '@tallerlab/contracts';

type Dato = FichaTecnica['datos'][number];
type Tarea = FichaTecnica['mantenimiento'][number];

/** Grupos en el orden en que el mecánico los busca; los demás van al final como vengan. */
export const ORDEN_GRUPOS = [
  'Aceite de motor',
  'Bujía',
  'Válvulas',
  'Llantas',
  'Transmisión y cadena',
  'Caja',
  'Frenos',
  'Dirección',
  'Carburación e inyección',
  'Motor',
  'Suspensión',
  'Eléctrico',
  'Refrigeración',
  'Aire acondicionado',
  'Capacidades',
];

export function porGrupo(datos: readonly Dato[]): [string, Dato[]][] {
  const grupos = new Map<string, Dato[]>();
  for (const d of datos) grupos.set(d.grupo, [...(grupos.get(d.grupo) ?? []), d]);
  const lugar = (g: string) => {
    const i = ORDEN_GRUPOS.indexOf(g);
    return i === -1 ? ORDEN_GRUPOS.length : i;
  };
  return [...grupos].sort(([a], [b]) => lugar(a) - lugar(b));
}

/** Marcas en orden alfabético, cada una con sus modelos. */
export function porMarca(fichas: readonly FichaResumen[]): [string, FichaResumen[]][] {
  const grupos = new Map<string, FichaResumen[]>();
  for (const f of fichas) grupos.set(f.marca, [...(grupos.get(f.marca) ?? []), f]);
  return [...grupos]
    .map(([marca, modelos]): [string, FichaResumen[]] => [
      marca,
      modelos.toSorted((a, b) => a.modelo.localeCompare(b.modelo, 'es', { numeric: true })),
    ])
    .sort(([a], [b]) => a.localeCompare(b, 'es'));
}

export function porKilometraje(tareas: readonly Tarea[]): [number, Tarea[]][] {
  const grupos = new Map<number, Tarea[]>();
  for (const t of tareas) grupos.set(t.cadaKm, [...(grupos.get(t.cadaKm) ?? []), t]);
  return [...grupos].sort(([a], [b]) => a - b);
}

/** El manual o el sitio web, sin la página. */
export function nombreFuente(fuente: Dato['fuente']): string {
  return 'url' in fuente
    ? new URL(fuente.url).hostname.replace(/^www\./, '')
    : fuente.archivo.replace(/\.pdf$/i, '');
}

/** "Manual de taller, pág. 12" o el dominio de la página web, con la página si es un PDF. */
export function textoFuente(fuente: Dato['fuente']): string {
  const nombre = nombreFuente(fuente);
  return fuente.pagina ? `${nombre}, pág. ${fuente.pagina}` : nombre;
}

/** En la tabla del manual, lo que se cambia pesa más que lo que solo se revisa. */
export function esCambio(tarea: string): boolean {
  return /\bcambiar\b|\breemplazar\b|\bprimer cambio\b/i.test(tarea);
}
