import type { RegresoPendiente, RegresoServicio } from '@tallerlab/contracts';

const UNIDADES = {
  DIAS: ['día', 'días'],
  MESES: ['mes', 'meses'],
  ANIOS: ['año', 'años'],
} as const;

const enKm = (km: number) => `${km.toLocaleString('es-CO')} km`;

/** "Vuelve en 45 días o 5.000 km, sin costo". null si no se anotó plazo. */
export function plazoDeRegreso({
  vidaKm,
  vidaTiempo,
  vidaUnidad,
  sinCosto,
}: Omit<RegresoServicio, 'lineaId' | 'descripcion'>): string | null {
  const tiempo =
    vidaTiempo !== null && `${vidaTiempo} ${UNIDADES[vidaUnidad][vidaTiempo === 1 ? 0 : 1]}`;
  const partes = [tiempo, vidaKm !== null && enKm(vidaKm)].filter(Boolean);
  return partes.length > 0
    ? `Vuelve en ${partes.join(' o ')}${sinCosto ? ', sin costo' : ''}`
    : null;
}

const enPalabras = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

/** "Para el 14 de febrero de 2027 o los 45.000 km. Se le dijo en la orden 123." */
export function cuandoSeLeDijo({ fecha, km, ordenNumero }: RegresoPendiente): string {
  const partes = [
    fecha && `el ${enPalabras.format(new Date(fecha))}`,
    km !== null && `los ${enKm(km)}`,
  ].filter(Boolean);
  return `Para ${partes.join(' o ')}. Se le dijo en la orden ${ordenNumero}.`;
}
