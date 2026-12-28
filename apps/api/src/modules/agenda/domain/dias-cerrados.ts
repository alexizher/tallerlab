import { diaSemanaColombia } from '../../../shared/domain/index.js';

const DIA_MS = 86_400_000;
const DOMINGO = 0;
const LUNES = 1;

/** Festivos que caen siempre en su fecha (Ley 51 de 1983). */
const FIJOS: readonly [number, number, string][] = [
  [1, 1, 'Año Nuevo'],
  [5, 1, 'Día del Trabajo'],
  [7, 20, 'Día de la Independencia'],
  [8, 7, 'Batalla de Boyacá'],
  [12, 8, 'Inmaculada Concepción'],
  [12, 25, 'Navidad'],
];

/** Festivos que se corren al lunes siguiente si no caen en lunes (Ley Emiliani). */
const TRASLADABLES: readonly [number, number, string][] = [
  [1, 6, 'Reyes Magos'],
  [3, 19, 'San José'],
  [6, 29, 'San Pedro y San Pablo'],
  [8, 15, 'Asunción de la Virgen'],
  [10, 12, 'Día de la Raza'],
  [11, 1, 'Todos los Santos'],
  [11, 11, 'Independencia de Cartagena'],
];

/** Días después del domingo de Pascua. Los de Semana Santa no se corren. */
const DE_PASCUA: readonly [number, string, boolean][] = [
  [-3, 'Jueves Santo', false],
  [-2, 'Viernes Santo', false],
  [39, 'Ascensión del Señor', true],
  [60, 'Corpus Christi', true],
  [68, 'Sagrado Corazón', true],
];

/** Domingo de Pascua (algoritmo anónimo gregoriano, de Meeus). */
function pascua(anio: number): number {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(anio, mes - 1, dia);
}

function alLunes(instante: number): number {
  const diaSemana = new Date(instante).getUTCDay();
  return instante + ((LUNES - diaSemana + 7) % 7) * DIA_MS;
}

const aFecha = (instante: number) => new Date(instante).toISOString().slice(0, 10);

const cache = new Map<number, ReadonlyMap<string, string>>();

/** Festivos de Colombia del año, fecha AAAA-MM-DD → nombre, en orden de fecha. */
export function festivosDelAnio(anio: number): ReadonlyMap<string, string> {
  const guardado = cache.get(anio);
  if (guardado) return guardado;
  const domingoPascua = pascua(anio);
  const lista: [number, string][] = [
    ...FIJOS.map(([mes, dia, nombre]): [number, string] => [Date.UTC(anio, mes - 1, dia), nombre]),
    ...TRASLADABLES.map(([mes, dia, nombre]): [number, string] => [
      alLunes(Date.UTC(anio, mes - 1, dia)),
      nombre,
    ]),
    ...DE_PASCUA.map(([dias, nombre, seCorre]): [number, string] => {
      const fecha = domingoPascua + dias * DIA_MS;
      return [seCorre ? alLunes(fecha) : fecha, nombre];
    }),
  ];
  const festivos = new Map(
    [...lista].sort((x, y) => x[0] - y[0]).map(([t, nombre]) => [aFecha(t), nombre]),
  );
  cache.set(anio, festivos);
  return festivos;
}

/** Motivo por el que el taller no atiende esa fecha sin que nadie lo configure. */
export function cierreFijo(fecha: string): string | null {
  if (diaSemanaColombia(fecha) === DOMINGO) return 'Domingo';
  return festivosDelAnio(Number(fecha.slice(0, 4))).get(fecha) ?? null;
}

export interface DiaCerradoVista {
  readonly fecha: string;
  readonly motivo: string;
  readonly fijo: boolean;
}

/** Une los cierres fijos del rango con los que bloqueó el taller, en orden de fecha. */
export function diasCerrados(
  fechas: readonly string[],
  bloqueados: ReadonlyMap<string, string>,
): DiaCerradoVista[] {
  return fechas.flatMap((fecha): DiaCerradoVista[] => {
    const fijo = cierreFijo(fecha);
    if (fijo) return [{ fecha, motivo: fijo, fijo: true }];
    const motivo = bloqueados.get(fecha);
    return motivo ? [{ fecha, motivo, fijo: false }] : [];
  });
}
