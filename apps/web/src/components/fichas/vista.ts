import type { FichaTecnica } from '@tallerlab/contracts';
import { esCambio, nombreFuente, textoFuente } from './agrupar';

type Dato = FichaTecnica['datos'][number];
type Tarea = FichaTecnica['mantenimiento'][number];

export const sinTildes = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export interface ValorPartido {
  readonly principal: string;
  readonly detalle?: string;
}

/** "29 PSI (200 kPa)" se lee en grande como 29 PSI, con 200 kPa debajo. */
export function partirValor(valor: string): ValorPartido {
  const partes = /^([^()]+?)\s*\(([^()]+)\)$/.exec(valor);
  return partes?.[1] && partes[2]
    ? { principal: partes[1], detalle: partes[2] }
    : { principal: valor };
}

export interface NumeroConUnidad {
  readonly numero: string;
  readonly unidad?: string;
}

/** Cifra o rango seguido de una sola unidad; cualquier otro valor queda entero en `numero`. */
export function numeroYUnidad(valor: string): NumeroConUnidad {
  const partes = /^(\d[\d.,]*(?:\s*(?:-|a|±)\s*\d[\d.,]*)?)\s*([^\d\s,;/]+)$/.exec(valor);
  return partes?.[1] && partes[2] ? { numero: partes[1], unidad: partes[2] } : { numero: valor };
}

/** Los dos datos que más se consultan de cada grupo, en el orden en que se muestran. */
const PRINCIPALES: Readonly<Record<string, readonly RegExp[]>> = {
  'Aceite de motor': [
    /^(capacidad|cantidad).*(cambi|dren|servicio|relleno|con filtro)/,
    /^(viscosidad|tipo)/,
  ],
  Bujía: [/^referencia|marca|referencia$/, /^(calibracion|luz|cambio)/],
  Válvulas: [/admision/, /escape/],
  Llantas: [/^presion delantera/, /^presion trasera/],
};

/** Aparta los datos que van en grande. Lo que no es principal queda en `resto`: nada se esconde. */
export function principales(
  grupo: string,
  datos: readonly Dato[],
): { readonly grandes: readonly Dato[]; readonly resto: readonly Dato[] } {
  const grandes = (PRINCIPALES[grupo] ?? []).reduce<readonly Dato[]>((elegidos, patron) => {
    const dato = datos.find((d) => !elegidos.includes(d) && patron.test(sinTildes(d.nombre)));
    return dato ? [...elegidos, dato] : elegidos;
  }, []);
  return { grandes, resto: datos.filter((d) => !grandes.includes(d)) };
}

/** Dentro de "Bujía" ya se entiende qué se calibra: sin la aclaración cabe en un renglón. */
export function nombreCorto(nombre: string): string {
  return nombre.replace(/ \((distancia entre electrodos|espacio de chispa|brecha)\)$/, '');
}

/** Mueve la llanta una correa: no lleva cadena, piñón ni corona. */
export function esDeCorrea(ficha: FichaTecnica): boolean {
  const textos = [
    ...ficha.datos
      .filter((d) => d.grupo === 'Transmisión y cadena')
      .map((d) => `${d.nombre} ${d.valor}`),
    ...ficha.mantenimiento.map((t) => t.tarea),
  ].map(sinTildes);
  const alguno = (patron: RegExp) => textos.some((t) => patron.test(t));
  // El aceite de transmisión aparte también lo usan motos de dos tiempos, pero esas tienen cadena.
  return (
    !ficha.kitArrastre &&
    alguno(/correa|\bcvt\b|variador|aceite de transmision/) &&
    !alguno(/cadena(?! de (la leva|distribucion))|corona/)
  );
}

/** Solo las motos de cadena llevan piñón y corona. */
export const llevaKit = (ficha: FichaTecnica): boolean =>
  ficha.tipo === 'MOTO' && !esDeCorrea(ficha);

/** En un carro las cuatro llantas llevan la misma medida, y el torque de rueda va con ellas. */
export function llantasDeCarro({ datos, torques }: FichaTecnica): readonly Dato[] {
  return [
    ...datos.filter((d) => d.grupo === 'Llantas'),
    ...torques
      .filter((t) => /rueda/i.test(t.pieza))
      .map(({ pieza, ...torque }) => ({ ...torque, grupo: 'Llantas', nombre: pieza })),
  ];
}

/** Grupos que el mecánico consulta a cada rato. */
export const A_LA_MANO = Object.keys(PRINCIPALES);

export function datosRapidos(datos: readonly Dato[]): readonly Dato[] {
  return A_LA_MANO.flatMap(
    (grupo) =>
      principales(
        grupo,
        datos.filter((d) => d.grupo === grupo),
      ).grandes,
  );
}

interface Llanta {
  readonly medida: string;
  readonly presion: NumeroConUnidad;
  readonly conParrillero?: string;
}

export interface Llantas {
  readonly delantera: Llanta;
  readonly trasera: Llanta;
  readonly aclaraciones: readonly string[];
  readonly resto: readonly Dato[];
}

const SOLO = String.raw`(?: \((?:solo|solo conductor|solo conductor y con parrillero)\))?`;
const ACOMPANADO = String.raw` \(con (?:parrillero|pasajero|acompanante)\)`;
const medidaDe = (lado: string) =>
  new RegExp(`^(?:medida ${lado}|${lado}(?: \\(medida[^)]*\\))?)$`);
const presionDe = (lado: string, carga: string) => new RegExp(`^presion ${lado}${carga}$`);

/** null si la ficha no trae una medida y una presión claras por llanta: se listan sin dibujo. */
export function llantasDeFicha(datos: readonly Dato[]): Llantas | null {
  const usados: Dato[] = [];
  const unico = (patron: RegExp): string | null => {
    const [dato, otro] = datos.filter((d) => patron.test(sinTildes(d.nombre)));
    if (!dato || otro) return null;
    usados.push(dato);
    return partirValor(dato.valor).principal;
  };
  const llanta = (lado: string): Llanta | null => {
    const medida = unico(medidaDe(lado));
    const texto = unico(presionDe(lado, SOLO));
    const presion = texto ? numeroYUnidad(texto) : null;
    if (!medida || !presion?.unidad) return null;
    const conParrillero = unico(presionDe(lado, ACOMPANADO));
    return { medida, presion, ...(conParrillero && { conParrillero }) };
  };
  const delantera = llanta('delantera');
  const trasera = llanta('trasera');
  if (!delantera || !trasera) return null;
  return {
    delantera,
    trasera,
    aclaraciones: datos
      .filter((d) => usados.includes(d))
      .flatMap((d) => {
        const extra = [partirValor(d.valor).detalle, d.nota].filter(Boolean).join('. ');
        return extra ? [`${d.nombre}: ${extra}`] : [];
      }),
    resto: datos.filter((d) => !usados.includes(d)),
  };
}

export interface GrupoTrabajos {
  readonly titulo: string;
  readonly trabajos: readonly { readonly texto: string; readonly nota?: string }[];
}

const ACCIONES: readonly { titulo: string; es: (tarea: string) => boolean; obvias: RegExp }[] = [
  { titulo: 'Se cambia', es: esCambio, obvias: /^(cambiar|reemplazar)$/ },
  {
    titulo: 'Se ajusta',
    es: (t) => /ajust|calibr|gradu|aline|apret/.test(sinTildes(t)),
    obvias: /^((inspeccionar|verificar|revisar)(,| y) )?ajustar$/,
  },
  {
    titulo: 'Se limpia',
    es: (t) => /limpi/.test(sinTildes(t)),
    obvias: /^((inspeccionar|verificar|revisar)(,| y) )?limpiar$/,
  },
  {
    titulo: 'Se lubrica',
    es: (t) => /lubric|engras/.test(sinTildes(t)),
    obvias: /^((inspeccionar|verificar|revisar)(,| y) )?lubricar$/,
  },
  { titulo: 'Se revisa', es: () => true, obvias: /^(inspeccionar|verificar|revisar)$/ },
];

/** Las tareas de un kilometraje según lo que hay que hacer: primero lo que se cambia. */
export function trabajosDeRevision(tareas: readonly Tarea[]): readonly GrupoTrabajos[] {
  const accionDe = (t: Tarea) => ACCIONES.find((a) => a.es(t.tarea));
  return ACCIONES.map((accion) => ({
    titulo: accion.titulo,
    trabajos: tareas
      .filter((t) => accionDe(t) === accion)
      .map(({ tarea, nota }) => {
        const [pieza = tarea, hacer] = tarea.split(/: (.*)/);
        const texto = !hacer || accion.obvias.test(hacer) ? pieza : `${pieza} (${hacer})`;
        return { texto, ...(nota && { nota }) };
      }),
  })).filter((g) => g.trabajos.length > 0);
}

export function textoPagina(fuente: Dato['fuente'], unicoManual: boolean): string {
  return unicoManual && fuente.pagina ? `pág. ${fuente.pagina}` : textoFuente(fuente);
}

/** Los navegadores abren el PDF en la página con este sufijo. */
export const enlaceDeFuente = ({ url, pagina }: { url: string; pagina?: number | undefined }) =>
  pagina ? `${url}#page=${pagina}` : url;

const fuentesDe = (ficha: FichaTecnica) =>
  [...ficha.datos, ...ficha.torques, ...ficha.mantenimiento].map((x) => x.fuente);

/** Los manuales y sitios de donde sale la ficha, sin repetir. */
export const origenesDeFicha = (ficha: FichaTecnica): readonly string[] => [
  ...new Set(fuentesDe(ficha).map(nombreFuente)),
];

/** Con un solo documento basta la página; un mismo sitio puede publicar varios. */
export const esDeUnManual = (ficha: FichaTecnica): boolean =>
  new Set(fuentesDe(ficha).map((f) => ('url' in f ? f.url : f.archivo))).size === 1;
