const MINUTOS_HORA = 60;
const HORAS_DIA = 24;

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** "45 min", "3 h 20 min" o "2 días 5 h". */
export function duracion(horas: number): string {
  const minutos = Math.round(horas * MINUTOS_HORA);
  if (minutos < MINUTOS_HORA) return `${minutos} min`;
  if (minutos < HORAS_DIA * MINUTOS_HORA) {
    const resto = minutos % MINUTOS_HORA;
    return `${Math.floor(minutos / MINUTOS_HORA)} h${resto ? ` ${resto} min` : ''}`;
  }
  const enteras = Math.round(minutos / MINUTOS_HORA);
  const resto = enteras % HORAS_DIA;
  return `${plural(Math.floor(enteras / HORAS_DIA), 'día', 'días')}${resto ? ` ${resto} h` : ''}`;
}
