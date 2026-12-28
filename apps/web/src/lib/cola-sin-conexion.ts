import { ErrorApi } from './api';

/** Cuerpo de una petición guardada. Los archivos de un FormData se guardan como File. */
export type CuerpoGuardado =
  | { readonly tipo: 'json'; readonly valor: unknown }
  | { readonly tipo: 'formulario'; readonly campos: readonly [string, FormDataEntryValue][] };

export interface Pendiente {
  readonly id: number;
  /** Quien lo hizo. En una tablet compartida solo se reenvía con la sesión de esa persona. */
  readonly usuarioId: string;
  /** Lo que ve el taller en el indicador, por ejemplo "Orden 12: Empezar diagnóstico". */
  readonly descripcion: string;
  readonly ruta: string;
  readonly metodo: 'POST' | 'PATCH';
  readonly cuerpo: CuerpoGuardado;
  readonly creada: string;
  /** Mensaje de la API cuando la rechazó al reintentar. Ya no se reintenta. */
  readonly error?: string;
}

export type NuevoPendiente = Omit<Pendiente, 'id' | 'creada' | 'error'>;

export interface Almacen {
  agregar(pendiente: Omit<Pendiente, 'id'>): Promise<void>;
  /** En el orden en que se guardaron. */
  listar(): Promise<readonly Pendiente[]>;
  quitar(id: number): Promise<void>;
  marcarError(id: number, error: string): Promise<void>;
}

/** Estados con los que el proxy avisa que la API no contestó. */
const SIN_RESPUESTA = new Set([502, 503, 504]);

/** fetch lanza TypeError cuando no hay red; el proxy responde 502 si la API no contesta. */
export function esFallaDeRed(error: unknown): boolean {
  return (
    error instanceof TypeError || (error instanceof ErrorApi && SIN_RESPUESTA.has(error.status))
  );
}

export function guardarCuerpo(cuerpo: unknown): CuerpoGuardado {
  return cuerpo instanceof FormData
    ? { tipo: 'formulario', campos: [...cuerpo.entries()] }
    : { tipo: 'json', valor: cuerpo };
}

export function recuperarCuerpo(cuerpo: CuerpoGuardado): unknown {
  if (cuerpo.tipo === 'json') return cuerpo.valor;
  const formulario = new FormData();
  for (const [nombre, valor] of cuerpo.campos) formulario.append(nombre, valor);
  return formulario;
}

/** Las únicas peticiones que la cola acepta guardar y reenviar. */
const RUTAS_PERMITIDAS = [
  /^\/ordenes\/recepcion$/,
  /^\/ordenes\/[0-9a-f-]{36}\/(transiciones|propuestas)$/,
];

export function rutaPermitida(ruta: string): boolean {
  return RUTAS_PERMITIDAS.some((r) => r.test(ruta));
}

export async function encolar(almacen: Almacen, nuevo: NuevoPendiente, ahora = new Date()) {
  if (!rutaPermitida(nuevo.ruta)) throw new Error(`La ruta ${nuevo.ruta} no va por la cola`);
  return almacen.agregar({ ...nuevo, creada: ahora.toISOString() });
}

export type ResultadoVaciado = 'completa' | 'sin-red';

/**
 * Reenvía los pendientes en el orden en que se hicieron. Si la red vuelve a fallar se
 * detiene para no desordenarlos; si la API rechaza uno, queda marcado y sigue con el resto.
 */
export async function vaciarCola(
  almacen: Almacen,
  usuarioId: string,
  enviar: (pendiente: Pendiente) => Promise<void>,
): Promise<ResultadoVaciado> {
  for (const pendiente of await almacen.listar()) {
    if (pendiente.error || pendiente.usuarioId !== usuarioId) continue;
    if (!rutaPermitida(pendiente.ruta)) {
      await almacen.quitar(pendiente.id);
      continue;
    }
    try {
      await enviar(pendiente);
      await almacen.quitar(pendiente.id);
    } catch (error) {
      if (esFallaDeRed(error)) return 'sin-red';
      const mensaje = error instanceof Error ? error.message : 'No se pudo enviar';
      await almacen.marcarError(pendiente.id, mensaje);
    }
  }
  return 'completa';
}

/** Almacén en memoria, para pruebas y para navegadores sin IndexedDB. */
export function almacenEnMemoria(): Almacen {
  let siguiente = 1;
  let filas: Pendiente[] = [];
  return {
    async agregar(p) {
      filas = [...filas, { ...p, id: siguiente++ }];
    },
    async listar() {
      return filas;
    },
    async quitar(id) {
      filas = filas.filter((f) => f.id !== id);
    },
    async marcarError(id, error) {
      filas = filas.map((f) => (f.id === id ? { ...f, error } : f));
    },
  };
}
