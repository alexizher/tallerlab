/** Comillas siempre, y un apóstrofo ante = + - @ para que Excel no lo lea como fórmula. */
export function celdaCsv(valor: string | number): string {
  const texto = String(valor);
  const seguro = typeof valor === 'string' && /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
  return `"${seguro.replaceAll('"', '""')}"`;
}
