/** Fechas en hora de Colombia (UTC-5 todo el año), igual que la API. */
const DESFASE_MS = 5 * 60 * 60 * 1000;
const DIA_MS = 24 * 60 * 60 * 1000;

export function hoyColombia(): string {
  return new Date(Date.now() - DESFASE_MS).toISOString().slice(0, 10);
}

export function sumarDias(fecha: string, dias: number): string {
  return new Date(new Date(`${fecha}T12:00:00Z`).getTime() + dias * DIA_MS)
    .toISOString()
    .slice(0, 10);
}

/** Lunes de la semana de la fecha. */
export function lunesDe(fecha: string): string {
  const dia = new Date(`${fecha}T12:00:00Z`).getUTCDay();
  return sumarDias(fecha, dia === 0 ? -6 : 1 - dia);
}

const horaFmt = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  hour: 'numeric',
  minute: '2-digit',
});
const diaFmt = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const diaCortoFmt = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'UTC',
  weekday: 'short',
  day: 'numeric',
});

export function formatoHora(iso: string): string {
  return horaFmt.format(new Date(iso));
}

export function formatoDia(fecha: string): string {
  return diaFmt.format(new Date(`${fecha}T12:00:00Z`));
}

export function formatoDiaCorto(fecha: string): string {
  return diaCortoFmt.format(new Date(`${fecha}T12:00:00Z`));
}

/** Fecha local 'YYYY-MM-DD' de un instante ISO. */
export function fechaDe(iso: string): string {
  return new Date(new Date(iso).getTime() - DESFASE_MS).toISOString().slice(0, 10);
}
