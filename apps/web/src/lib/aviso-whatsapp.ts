import { type ConfiguracionTaller, whatsappTaller } from '@tallerlab/contracts';
import { normalizarCelular } from './celular';

export const CLAVE_WHATSAPP_LUEGO = 'tallerlab.whatsapp-luego';

const DIA_MS = 24 * 60 * 60 * 1000;
/** Después de "Ahora no": deja trabajar unos días y vuelve a preguntar. */
const DIAS_DE_ESPERA = 3;

export function tocaPedirWhatsapp(
  configuracion: Pick<ConfiguracionTaller, 'whatsapp'>,
  pospuestoEn: string | null,
  ahora: number,
): boolean {
  if (configuracion.whatsapp) return false;
  // Sin fecha, o con una que no se entiende, se pregunta.
  return !(ahora - Number(pospuestoEn ?? 0) < DIAS_DE_ESPERA * DIA_MS);
}

/** El celular en 10 dígitos, o null si no es un celular colombiano. */
export function leerWhatsapp(texto: string): string | null {
  const leido = whatsappTaller.safeParse(normalizarCelular(texto));
  return leido.success ? leido.data : null;
}
