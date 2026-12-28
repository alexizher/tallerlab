type Objeto = Record<string, unknown>;

export const esObjeto = (valor: unknown): valor is Objeto =>
  typeof valor === 'object' && valor !== null && !Array.isArray(valor);

export const comoObjeto = (valor: unknown): Objeto => (esObjeto(valor) ? valor : {});

export const comoTexto = (valor: unknown): string =>
  typeof valor === 'string' || typeof valor === 'number' ? String(valor) : '';
