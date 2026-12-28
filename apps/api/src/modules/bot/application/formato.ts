const pesos = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});
const fechaHora = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  hour: 'numeric',
  minute: '2-digit',
});
const dia = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});
const hora = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  hour: 'numeric',
  minute: '2-digit',
});
const distancia = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });

export const enPesos = (valor: number): string => pesos.format(valor);
export const enFechaHora = (instante: Date): string => fechaHora.format(instante);
export const enDia = (instante: Date): string => dia.format(instante);
export const enHora = (instante: Date): string => hora.format(instante);
export const enKm = (km: number): string => `${distancia.format(km)} km`;
