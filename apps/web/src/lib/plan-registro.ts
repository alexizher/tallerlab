import { type Funcion, type PlanTaller, planTaller } from '@tallerlab/contracts';

/** Plan que llega desde la landing (`/registro?plan=PRO`); cualquier otro valor se ignora. */
export function planDelRegistro(valor: unknown): PlanTaller | null {
  return planTaller.safeParse(valor).data ?? null;
}

export interface TextosDireccion {
  readonly etiqueta: string;
  readonly ayuda: string | null;
  readonly dominioPropio: boolean;
}

/**
 * Todo taller funciona en su subdominio de tallerlab.example. La conexión de un dominio propio aún
 * no existe: cuando esté, esa dirección queda de respaldo.
 */
export function textosDireccion(funciones: readonly Funcion[]): TextosDireccion {
  const dominioPropio = funciones.includes('DOMINIO_PROPIO');
  if (!dominioPropio) return { etiqueta: 'Dirección de tu taller', ayuda: null, dominioPropio };
  return {
    etiqueta: 'Dirección de respaldo en TallerLab',
    ayuda:
      'Tu taller funciona desde hoy en esta dirección. Cuando se pueda conectar tu propio dominio, esta dirección sigue sirviendo.',
    dominioPropio,
  };
}
