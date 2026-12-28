const DIA_MS = 86_400_000;
const fechaColombia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' });

export const fechaEnColombia = (ahora: Date) => fechaColombia.format(ahora);
export const fechaUtc = (fecha: string) => new Date(`${fecha}T00:00:00Z`);
export const inicioDelDia = (fecha: string) => new Date(`${fecha}T00:00:00-05:00`);
export const finDelDia = (fecha: string) => new Date(inicioDelDia(fecha).getTime() + DIA_MS);
