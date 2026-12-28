/** Cuántos días se deja de sugerir la app después de un "Ahora no". */
export const DIAS_SIN_SUGERIR = 30;
export const CLAVE_AHORA_NO = 'taller-inicial.instalar.ahora-no';
const MS_DIA = 24 * 60 * 60 * 1000;

export type FormaDeInstalar = 'directa' | 'iphone' | 'manual' | null;

interface Entorno {
  readonly agente: string;
  readonly yaInstalada: boolean;
  readonly hayAvisoDelNavegador: boolean;
  readonly ahoraNoEn: number | null;
  readonly ahora: number;
}

/**
 * Cómo ofrecer la app. Chrome, Edge y Samsung avisan que se puede instalar y la instalan con un
 * toque. Safari en iPhone no deja instalar desde la página: solo queda explicar Compartir →
 * Agregar a inicio. Sin prompt se dejan los pasos manuales para la solicitud desde el perfil.
 */
export function formaDeInstalar(e: Entorno): FormaDeInstalar {
  if (e.yaInstalada) return null;
  if (e.ahoraNoEn !== null && e.ahora - e.ahoraNoEn < DIAS_SIN_SUGERIR * MS_DIA) return null;
  if (e.hayAvisoDelNavegador) return 'directa';
  const esIphone = /iPhone|iPad|iPod/.test(e.agente);
  const esSafari = !/CriOS|FxiOS|EdgiOS/.test(e.agente);
  return esIphone && esSafari ? 'iphone' : null;
}

/** La decisión explícita desde el perfil no queda bloqueada por un Ahora no anterior. */
export function formaDesdePerfil(e: Entorno): FormaDeInstalar {
  if (e.yaInstalada) return null;
  return formaDeInstalar({ ...e, ahoraNoEn: null }) ?? 'manual';
}
