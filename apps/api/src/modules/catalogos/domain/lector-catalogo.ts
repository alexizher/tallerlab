/**
 * Lee el texto de un catálogo de partes (salida de `pdftotext -layout`) y saca las piezas
 * de cada lámina: sistema, referencia, código, descripción y cantidad.
 *
 * Sirve para los formatos de Kuntur, Rodar, QRM, Lumbre, DVS, Vicuna y MXT. Nativa, Zafiro
 * y Kiwo usan otro formato y varios de sus PDF son escaneos: de esos sale poco o nada.
 */

export interface PiezaLeida {
  readonly sistema: string;
  readonly ref: string;
  readonly codigo: string;
  readonly descripcion: string;
  readonly cantidad: number;
}

/** "FIG. 3 VALVULA", "FIGURA N° 1: CARCASAS (1/ 2)", "FIG.No.05 ...". */
const LAMINA =
  /^\s*FIG(?:URA)?\.?\s*(?:N[°ºo.]*\s*)?\.?\s*(?<n>[0-9A-Z-]+)\s*[:.-]?\s+(?<titulo>.+?)\s*$/i;
/** MXT: "VOLANTE   E-7". */
const LAMINA_MXT =
  /^\s*(?<titulo>[A-ZÁÉÍÓÚÑ][A-ZÁÉÍÓÚÑ0-9 /&.,()-]{2,60}?)\s{2,}(?<n>[A-Z]{1,2}-\d{1,3})\s*$/;
/** La fila de títulos de columna también empieza con "FIG.": no es una lámina. */
const TITULOS_COLUMNA = /\b(PARTE?|DESCRIP\w*|CANT\.?|REF\.?|NO\.)(\s|$)/i;
const CODIGO = String.raw`[0-9A-Z][0-9A-Z.\-–]{3,}[0-9A-Z]`;
const FILA = new RegExp(
  String.raw`^\s*(?<ref>[A-Z]?\d{1,3}[A-Z]?(?:-\d{1,3})?)\s+(?<codigo>${CODIGO})\s+(?:\d{13}\s+)?` +
    String.raw`(?<desc>\.?[A-Za-zÁÉÍÓÚÑáéíóúñ].*?)\s{2,}(?<cant>\d{1,3})(?:\s|$)`,
);

function tituloLamina(linea: string): string | null {
  const lamina = LAMINA.exec(linea);
  if (lamina?.groups && !(TITULOS_COLUMNA.test(linea) && !/FIGURA\s+N/i.test(linea))) {
    return limpiarSistema(lamina.groups['titulo'] ?? '');
  }
  const mxt = LAMINA_MXT.exec(linea);
  return mxt?.groups ? limpiarSistema(mxt.groups['titulo'] ?? '') : null;
}

/** Quita el título en inglés de al lado y la numeración "(1/ 2)" de láminas partidas. */
export function limpiarSistema(titulo: string): string {
  const [espanol = ''] = titulo.trim().split(/\s{3,}/);
  return espanol
    .replace(/\(\s*\d+\s*\/\s*\d+\s*\)/g, '')
    .replace(/\s+\d+$/, '')
    .replace(/[\s:.-]+$/, '')
    .trim()
    .toUpperCase();
}

export function leerCatalogo(texto: string): PiezaLeida[] {
  let sistema: string | null = null;
  const piezas: PiezaLeida[] = [];
  for (const linea of texto.split('\n')) {
    const titulo = tituloLamina(linea);
    if (titulo) {
      sistema = titulo;
      continue;
    }
    const fila = FILA.exec(linea)?.groups;
    if (!fila || !sistema || !/\d/.test(fila['codigo'] ?? '')) continue;
    piezas.push({
      sistema,
      ref: fila['ref'] ?? '',
      codigo: (fila['codigo'] ?? '').replace(/–/g, '-'),
      descripcion: (fila['desc'] ?? '').replace(/^\.+/, '').trim(),
      cantidad: Number(fila['cant']),
    });
  }
  return piezas;
}

/** Para cruzar con el inventario: "1S7–E2111-00" y "1s7e211100" son el mismo código. */
export function normalizarCodigo(codigo: string): string {
  return codigo.toUpperCase().replace(/[^0-9A-Z]/g, '');
}

const MARCAS: Record<string, string> = { VICUNI: 'Vicuna', QRM: 'QRM', DVS: 'DVS', MXT: 'MXT' };

/**
 * "KUNTUR KTZ150 MANUAL PARTES 2019.pdf" → Kuntur, "KTZ150 2019".
 * La marca sale de la carpeta del fabricante; el modelo, del nombre del archivo.
 */
export function datosDelArchivo(
  carpetaMarca: string,
  archivo: string,
): { marca: string; modelo: string } {
  const clave = carpetaMarca.trim().toUpperCase();
  const marca = MARCAS[clave] ?? clave.charAt(0) + clave.slice(1).toLowerCase();
  const modelo = archivo
    .replace(/\.pdf$/i, '')
    .replace(/\(\d+\)\s*$/, '')
    .replace(/m[a]?n?ual\s+(de\s+)?partes|cat[aá]logo\s+de\s+partes/gi, '')
    .replace(new RegExp(`^\\s*${clave}\\b`, 'i'), '')
    .replace(/\s+/g, ' ')
    .trim();
  return { marca, modelo };
}

const plano = (texto: string) => texto.toLowerCase().replace(/[^0-9a-z]/g, '');

/**
 * Qué tan bien un catálogo corresponde al modelo de la moto: 2 si el nombre del catálogo
 * contiene el modelo completo ("ktz150" en "ktz1502019"), 1 si comparten la parte numérica
 * o el primer nombre, 0 si no.
 */
export function parecidoModelo(modeloMoto: string, modeloCatalogo: string): number {
  const moto = plano(modeloMoto);
  const catalogo = plano(modeloCatalogo);
  if (!moto) return 0;
  if (catalogo.includes(moto)) return 2;
  const numero = /\d{2,4}/.exec(moto)?.[0];
  const nombre = /[a-z]{2,}/.exec(moto)?.[0];
  return (numero && catalogo.includes(numero)) || (nombre && catalogo.includes(nombre)) ? 1 : 0;
}
