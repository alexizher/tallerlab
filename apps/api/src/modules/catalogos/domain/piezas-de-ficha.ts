import type {
  FichaTecnica,
  KitArrastre,
  PiezaDeModelos,
  PiezasDeFicha,
  RevisionDeFicha,
} from '@tallerlab/contracts';

type Pieza = PiezasDeFicha['repuestos'][number];
type Dato = FichaTecnica['datos'][number];

const MAX_NOMBRE = 120;
/** La primera revisión (500 o 1.000 km) es de despegue: no dice cada cuánto se cambia. */
const PRIMER_CAMBIO_KM = 1000;

const TAREA = /^(.+): (.+)$/;
const VERBOS = new Set([
  'cambiar',
  'reemplazar',
  'ajustar',
  'limpiar',
  'lubricar',
  'verificar',
  'inspeccionar',
]);
const ES_CAMBIO = /^(cambiar|reemplazar)$/;

const MARCA = /\b(CHISPAX|IGNIS|Chispal|Voltara|Acumax|Cadenal)\b/i;
const marcaDe = (texto: string): string | null => {
  const marcas = new Set(texto.match(new RegExp(MARCA, 'gi')));
  return marcas.size === 1 ? ([...marcas][0] ?? null) : null;
};

/** Sin las aclaraciones entre paréntesis del manual. */
const limpio = (texto: string) =>
  texto
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Un modelo que salió en varias versiones trae el dato repetido, uno por versión. */
const buscarTodos = (datos: readonly Dato[], grupo: string, nombre: RegExp): string[] =>
  datos.filter((d) => d.grupo === grupo && nombre.test(d.nombre)).map((d) => d.valor);

const buscar = (datos: readonly Dato[], grupo: string, nombre: RegExp): string | null =>
  buscarTodos(datos, grupo, nombre)[0] ?? null;

/** Cada cuántos km se cambia: lo que más se repite entre un cambio y el siguiente del plan. */
export function intervaloKm(cambios: readonly number[]): number | null {
  const todos = [...new Set(cambios)].sort((a, b) => a - b);
  const sinDespegue = todos.filter((k) => k > PRIMER_CAMBIO_KM);
  const km = sinDespegue.length > 0 ? sinDespegue : todos;
  const saltos = km.slice(1).map((k, i) => k - (km[i] ?? 0));
  if (saltos.length === 0) return km[0] && km[0] > PRIMER_CAMBIO_KM ? km[0] : null;
  const veces = (salto: number) => saltos.filter((s) => s === salto).length;
  return [...saltos].sort((a, b) => veces(b) - veces(a) || a - b)[0] ?? null;
}

/** El plan abrevia algunas piezas: así las pide el taller. */
const nombreDePlan = (pieza: string): string => {
  if (/^aceite motor$/i.test(pieza)) return 'Aceite de motor';
  if (/correa(?! de (accesorios|repartici[oó]n))/i.test(pieza)) return 'Correa de transmisión CVT';
  return limpio(pieza);
};

/** Lo que el plan de mantenimiento manda cambiar, con su intervalo. */
function cambiosDelPlan(ficha: FichaTecnica): Map<string, number | null> {
  const km = new Map<string, number[]>();
  for (const { tarea, cadaKm } of ficha.mantenimiento) {
    const [, pieza, accion] = TAREA.exec(tarea) ?? [];
    if (!pieza || !accion || !ES_CAMBIO.test(accion)) continue;
    const nombre = nombreDePlan(pieza);
    km.set(nombre, [...(km.get(nombre) ?? []), cadaKm]);
  }
  return new Map([...km].map(([nombre, cambios]) => [nombre, intervaloKm(cambios)]));
}

function bujia(datos: readonly Dato[]): string | null {
  const referencia = buscar(datos, 'Bujía', /^referencia/i);
  if (referencia) return `Bujía ${limpio(referencia)}`;
  const juego = buscar(datos, 'Bujía', /^cantidad y referencia/i);
  return juego ? `Juego de ${limpio(juego)}` : null;
}

/** El manual de un carro admite varias viscosidades: salen todas y el taller escoge. */
function aceites({ tipo: vehiculo, datos }: FichaTecnica): string[] {
  const viscosidades = buscarTodos(datos, 'Aceite de motor', /^(tipo|viscosidad)/i).flatMap(
    (tipo) =>
      (tipo.match(/\d{1,2}W-?\d{2}/g) ?? [])
        .slice(0, vehiculo === 'CARRO' ? undefined : 1)
        .map((v) => v.replace('-', '')),
  );
  return [...new Set(viscosidades)].map((v) => `Aceite de motor SAE ${v}`);
}

function llantas(datos: readonly Dato[], lado: 'delantera' | 'trasera'): string[] {
  const medidas = buscarTodos(datos, 'Llantas', new RegExp(`^(?!.*presi[oó]n).*${lado}`, 'i'));
  return [...new Set(medidas.map((m) => `Llanta ${lado} ${limpio(m)}`))];
}

function piezasDelKit(kit: KitArrastre | undefined): string[] {
  if (!kit) return [];
  const { paso, eslabones, pinon, corona } = kit;
  const cadena = paso && `${paso}${eslabones ? ` x ${eslabones}` : ''}`;
  return [
    cadena && pinon && corona && `Kit de arrastre ${cadena}, piñón ${pinon}, corona ${corona}`,
    cadena && `Cadena ${cadena}`,
    pinon && `Piñón de salida de ${pinon} dientes`,
    corona && `Corona de ${corona} dientes`,
  ].filter((p): p is string => Boolean(p));
}

/** "10.000 km o 12 meses": el intervalo escrito en la ficha. */
function vidaDeDato(datos: readonly Dato[], grupo: string, nombre: RegExp): number | null {
  const km = /^([\d.]+) km\b/.exec(buscar(datos, grupo, nombre) ?? '')?.[1];
  return km ? Number(km.replaceAll('.', '')) : null;
}

/** Pieza con el dato exacto del manual y la tarea del plan que dice cada cuánto se cambia. */
function conDatoExacto(
  ficha: FichaTecnica,
): { nombre: string; plan?: RegExp; nota?: string; vidaKm?: number | null }[] {
  const { datos } = ficha;
  const cantidad = buscar(datos, 'Aceite de motor', /cambi(o|ar)|al drenar|drenado/i);
  const frenos = buscar(datos, 'Frenos', /^l[ií]quido de frenos/i);
  const dot = frenos && /DOT \d(?:\.\d)?(?: o DOT \d(?:\.\d)?)?/.exec(frenos)?.[0];
  const baterias = buscarTodos(datos, 'Eléctrico', /^bater[ií]a( \(|$)/i);
  const lista = [
    ...aceites(ficha).map((nombre) => ({
      nombre,
      plan: /^aceite (de )?motor( y filtro)?$/i,
      vidaKm: vidaDeDato(datos, 'Aceite de motor', /^cada cu[aá]nto$/i),
      ...(cantidad && /\d\s*(ml|l|cc)\b/i.test(cantidad) ? { nota: `Lleva ${cantidad}` } : {}),
    })),
    { nombre: bujia(datos), plan: /^buj[ií]a/i },
    {
      nombre: dot ? `Líquido de frenos ${dot}` : null,
      plan: /^l[ií]quido de frenos( y embrague)?$/i,
    },
    ...piezasDelKit(ficha.kitArrastre).map((nombre) => ({ nombre })),
    ...llantas(datos, 'delantera').map((nombre) => ({ nombre })),
    ...llantas(datos, 'trasera').map((nombre) => ({ nombre })),
    ...baterias.map((bateria) => ({ nombre: `Batería ${limpio(bateria)}` })),
  ];
  return lista.flatMap(({ nombre, ...resto }) => (nombre ? [{ nombre, ...resto }] : []));
}

const mayusculaInicial = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const minusculaInicial = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/** "Filtro de aire: limpiar/lubricar, ajustar" → "Limpiar, lubricar y ajustar filtro de aire". */
function trabajo(tarea: string): string | null {
  const [, pieza, accion] = TAREA.exec(tarea) ?? [];
  if (!pieza || !accion) return null;
  const verbos = accion.split(/\s*(?:,|\/| y )\s*/).filter(Boolean);
  // Lo que no son verbos sueltos es una nota del manual, no un trabajo.
  if (!verbos.every((v) => VERBOS.has(v))) return null;
  const lista = verbos.join(', ').replace(/, ([^,]+)$/, ' y $1');
  return mayusculaInicial(`${lista} ${minusculaInicial(nombreDePlan(pieza))}`).slice(0, MAX_NOMBRE);
}

type Tarea = FichaTecnica['mantenimiento'][number];

const kmDe = (texto: string) => Number(texto.replace(/\./g, ''));

/** La fila que en vez de columnas dice "cada 1000 km": su kilometraje no es una revisión. */
const FILA_CON_INTERVALO = /^(.+), cada ([\d.]+) km$/;
/** La que tiene una columna y de ahí en adelante un intervalo, en la nota. */
const NOTA_CON_INTERVALO = /^Después cada ([\d.]+) km$/;

/** Lo que se repite entre columnas: qué se hace, cada cuánto y desde qué kilometraje. */
function repetido({ tarea, nota, cadaKm }: Tarea) {
  const [, base, cada] = FILA_CON_INTERVALO.exec(tarea) ?? [];
  if (base && cada) return { tarea: base, cada: kmDe(cada), desde: cadaKm };
  const [, despues] = NOTA_CON_INTERVALO.exec(nota ?? '') ?? [];
  return despues ? { tarea, cada: kmDe(despues), desde: cadaKm + kmDe(despues) } : null;
}

const enTrabajo = (tarea: string) => trabajo(tarea) ?? limpio(tarea);

/**
 * Las revisiones de la tabla del manual. Hay manuales sin tabla, que dicen "cada 5.000 km": ahí
 * ningún trabajo se repite, el kilometraje es un intervalo y no se arma ningún plan.
 */
export function planDeFicha({ mantenimiento }: FichaTecnica): RevisionDeFicha[] {
  if (new Set(mantenimiento.map((t) => t.tarea)).size === mantenimiento.length) return [];
  const conColumna = mantenimiento.filter((t) => !FILA_CON_INTERVALO.test(t.tarea));
  const repetidos = mantenimiento.flatMap((t) => repetido(t) ?? []);
  const columnas = [...new Set(conColumna.map((t) => t.cadaKm))].sort((a, b) => a - b);
  return columnas.map((km) => {
    const propios = conColumna.filter((t) => t.cadaKm === km).map((t) => enTrabajo(t.tarea));
    const deIntervalo = repetidos
      .filter(({ desde }) => km >= desde)
      .map(({ tarea, cada }) => `${enTrabajo(tarea)} (cada ${cada.toLocaleString('es-CO')} km)`);
    return { km, trabajos: [...new Set([...propios, ...deIntervalo])] };
  });
}

/** Las piezas de varias fichas sin repetir, primero las que sirven a más modelos. */
export function piezasDeModelos(fichas: readonly FichaTecnica[]): PiezaDeModelos[] {
  const piezas = new Map<string, PiezaDeModelos>();
  for (const { modelo, repuestos } of fichas.map(piezasDeFicha)) {
    for (const { nombre, vidaKm } of repuestos) {
      const vista = piezas.get(nombre);
      piezas.set(nombre, {
        nombre,
        modelos: [...(vista?.modelos ?? []), modelo],
        vidaKm: vista && vista.vidaKm !== vidaKm ? null : vidaKm,
      });
    }
  }
  return [...piezas.values()].sort((a, b) => b.modelos.length - a.modelos.length);
}

/** Lo que la ficha del modelo permite llenar al cotizar, para que nadie lo escriba. */
export function piezasDeFicha(ficha: FichaTecnica): PiezasDeFicha {
  const plan = cambiosDelPlan(ficha);
  const exactas = conDatoExacto(ficha);
  const repuestos: Pieza[] = exactas.map(({ nombre, plan: tarea, nota, vidaKm }) => ({
    nombre: nombre.slice(0, MAX_NOMBRE),
    marca: marcaDe(nombre),
    nota: nota ?? null,
    // Si el manual dice "cada 5.000 km", eso manda: la tabla solo trae las columnas de 10.000.
    vidaKm: vidaKm ?? (tarea && [...plan].find(([n]) => tarea.test(n))?.[1]) ?? null,
  }));
  // Lo que el plan cambia y no tiene dato exacto: filtros, aceite de suspensión...
  const resto = [...plan]
    .filter(([nombre]) => !exactas.some((e) => e.plan?.test(nombre)))
    .map(([nombre, vidaKm]) => ({
      nombre: nombre.slice(0, MAX_NOMBRE),
      marca: null,
      nota: null,
      vidaKm,
    }));
  const trabajos = ficha.mantenimiento.flatMap(({ tarea }) => trabajo(tarea) ?? []);
  return {
    modelo: `${ficha.marca} ${ficha.modelo}`,
    repuestos: [...repuestos, ...resto],
    trabajos: [...new Set(trabajos)],
    plan: planDeFicha(ficha),
  };
}
