const pesos = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

export function formatoPesos(valor: number): string {
  return pesos.format(valor);
}

const MINUTOS_HORA = 60;
const decimal = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });

/** El taller escribe la duración en horas, con coma o punto ("1,5"); el API guarda minutos. */
export function horasAMinutos(horas: string): number {
  return Math.round(Number(horas.replace(',', '.')) * MINUTOS_HORA);
}

/** "media hora", "1 hora", "1,5 horas"; si no cae en media hora, "1 h 15 min". */
export function textoDuracion(minutos: number): string {
  if (minutos === MINUTOS_HORA / 2) return 'media hora';
  if (minutos % (MINUTOS_HORA / 2) !== 0) {
    const horas = Math.floor(minutos / MINUTOS_HORA);
    const resto = minutos % MINUTOS_HORA;
    return horas ? `${horas} h ${resto} min` : `${resto} min`;
  }
  const horas = minutos / MINUTOS_HORA;
  return `${decimal.format(horas)} ${horas === 1 ? 'hora' : 'horas'}`;
}
