const ENTIDADES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export const escaparHtml = (texto: string): string =>
  texto.replace(/[&<>"']/g, (caracter) => ENTIDADES[caracter] ?? caracter);
