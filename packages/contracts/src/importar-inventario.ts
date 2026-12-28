import { z } from 'zod';

/** Máximo de filas por archivo: un taller pequeño tiene cientos, no miles. */
export const MAX_FILAS_IMPORTACION = 3000;

export const filaInventario = z.object({
  fila: z.number().int().positive(),
  sku: z.string().trim().min(1, 'Falta el código').max(60),
  nombre: z.string().trim().min(2, 'Falta el nombre').max(120),
  marca: z.string().trim().max(80).optional(),
  precioVenta: z.number({ error: 'Precio de venta inválido' }).min(0).max(1_000_000_000),
  costo: z.number().min(0).max(1_000_000_000).optional(),
  cantidad: z.number().min(0).max(100_000).optional(),
  stockMinimo: z.number().min(0).max(100_000).optional(),
});
export type FilaInventario = z.infer<typeof filaInventario>;

export const importarInventario = z.object({
  /** true: solo revisa y cuenta, no guarda nada. */
  simular: z.boolean(),
  filas: z.array(filaInventario).min(1).max(MAX_FILAS_IMPORTACION),
});
export type ImportarInventario = z.infer<typeof importarInventario>;

export const errorFila = z.object({ fila: z.number(), mensaje: z.string() });
export type ErrorFila = z.infer<typeof errorFila>;

export const resultadoImportacion = z.object({
  guardado: z.boolean(),
  nuevos: z.number(),
  actualizados: z.number(),
  errores: z.array(errorFila),
});
export type ResultadoImportacion = z.infer<typeof resultadoImportacion>;

/** Encabezados aceptados, ya normalizados (minúsculas, sin tildes ni espacios). */
const COLUMNAS: Record<string, keyof Omit<FilaInventario, 'fila'>> = {
  codigo: 'sku',
  sku: 'sku',
  referencia: 'sku',
  nombre: 'nombre',
  descripcion: 'nombre',
  marca: 'marca',
  precio_venta: 'precioVenta',
  precio: 'precioVenta',
  costo: 'costo',
  costo_unitario: 'costo',
  cantidad: 'cantidad',
  stock: 'cantidad',
  existencias: 'cantidad',
  stock_minimo: 'stockMinimo',
  minimo: 'stockMinimo',
};
const NUMERICAS = new Set(['precioVenta', 'costo', 'cantidad', 'stockMinimo']);

export const PLANTILLA_INVENTARIO = [
  'codigo;nombre;marca;precio_venta;costo;cantidad;stock_minimo',
  'FIL-001;Filtro de aceite KMAX;Kuntur;18000;11000;12;3',
  '7701234567890;Pastillas de freno delanteras;Rodar;35000;22000;6;2',
  'ACE-20W50;Aceite 20W50 1/4;Lubrix;28.500;19.000;24;6',
].join('\r\n');

const normalizar = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase().replace(/\s+/g, '_');

/** Lee "$ 12.500", "12500", "12.500,50" o "12,500.50" como número. */
export function leerNumero(crudo: string): number | undefined {
  const t = crudo.replace(/[$\s]/g, '');
  if (t === '') return undefined;
  let limpio: string;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) limpio = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) limpio = t.replace(/,/g, '');
  else limpio = t.replace(',', '.');
  const n = Number(limpio);
  return Number.isFinite(n) ? n : Number.NaN;
}

/** Separa una línea CSV respetando comillas ("Filtro; grande"). */
function celdas(linea: string, separador: string): string[] {
  const salida: string[] = [];
  let actual = '';
  let entreComillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (c === '"' && entreComillas && linea[i + 1] === '"') {
      actual += '"';
      i++;
    } else if (c === '"') entreComillas = !entreComillas;
    else if (c === separador && !entreComillas) {
      salida.push(actual);
      actual = '';
    } else actual += c;
  }
  salida.push(actual);
  return salida.map((x) => x.trim());
}

export interface LecturaCsv {
  readonly filas: FilaInventario[];
  readonly errores: ErrorFila[];
}

/** Convierte el CSV exportado de Excel en filas validadas, con el error de cada fila. */
export function leerCsvInventario(texto: string): LecturaCsv {
  const lineas = texto.replace(/^\uFEFF/, '').split(/\r?\n/);
  const encabezado = lineas[0] ?? '';
  const separador =
    (encabezado.match(/;/g)?.length ?? 0) >= (encabezado.match(/,/g)?.length ?? 0) ? ';' : ',';
  const campos = celdas(encabezado, separador).map((h) => COLUMNAS[normalizar(h)]);
  const faltan = (['sku', 'nombre', 'precioVenta'] as const).filter((c) => !campos.includes(c));
  if (faltan.length > 0) {
    return {
      filas: [],
      errores: [{ fila: 1, mensaje: 'El encabezado debe tener codigo, nombre y precio_venta' }],
    };
  }

  const filas: FilaInventario[] = [];
  const errores: ErrorFila[] = [];
  const vistos = new Map<string, number>();
  lineas.slice(1).forEach((linea, i) => {
    const fila = i + 2;
    if (linea.trim() === '' || /^[;,\s]*$/.test(linea)) return;
    const valores = celdas(linea, separador);
    const crudo: Record<string, unknown> = { fila };
    campos.forEach((campo, j) => {
      const valor = valores[j] ?? '';
      if (!campo || valor === '') return;
      crudo[campo] = NUMERICAS.has(campo) ? leerNumero(valor) : valor;
    });
    const r = filaInventario.safeParse(crudo);
    if (!r.success) {
      errores.push({ fila, mensaje: r.error.issues.map(mensajeDe).join('; ') });
      return;
    }
    const clave = r.data.sku.toUpperCase();
    const anterior = vistos.get(clave);
    if (anterior !== undefined) {
      errores.push({ fila, mensaje: `El código ${r.data.sku} ya está en la fila ${anterior}` });
      return;
    }
    vistos.set(clave, fila);
    filas.push(r.data);
  });
  return { filas, errores };
}

const NOMBRES: Record<string, string> = {
  sku: 'código',
  nombre: 'nombre',
  precioVenta: 'precio de venta',
  costo: 'costo',
  cantidad: 'cantidad',
  stockMinimo: 'stock mínimo',
  marca: 'marca',
};

function mensajeDe(issue: z.core.$ZodIssue): string {
  const campo = NOMBRES[String(issue.path[0])] ?? String(issue.path[0]);
  if (issue.code === 'invalid_type') return `Falta o no es válido: ${campo}`;
  if (issue.code === 'too_small') return `${campo}: valor muy bajo o vacío`;
  if (issue.code === 'too_big') return `${campo}: valor muy alto`;
  return `${campo}: ${issue.message}`;
}
