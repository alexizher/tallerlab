/** Escapa \, % y _ para que ILIKE busque el texto tal cual. */
export const textoLiteral = (texto: string) => texto.replace(/[\\%_]/g, (c) => `\\${c}`);
