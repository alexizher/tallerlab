import { createHash } from 'node:crypto';

/** Lo que viaja en un botón del bot. Telegram admite 64 bytes por botón. */
export const ACCION = {
  MENU: 'menu',
  CLIENTE: 'cliente',
  RESERVAR: 'reservar',
  ESTADO: 'estado',
  REPUESTOS: 'repuestos',
  CITAS: 'citas',
  CERCA: 'cerca',
  VER_REPUESTO: 'rv',
  APROBAR: 'ra',
  PREGUNTAR_RECHAZO: 'rp',
  RECHAZAR: 'rr',
  VER_CITA: 'cv',
  CONFIRMAR_CITA: 'cc',
  PREGUNTAR_CANCELACION: 'cp',
  CANCELAR_CITA: 'cx',
  CAMBIAR_CITA: 'cm',
  ELEGIR_DIA: 'cd',
  ELEGIR_HORA: 'ch',
} as const;
export type CodigoAccion = (typeof ACCION)[keyof typeof ACCION];

const CODIGOS: ReadonlySet<string> = new Set(Object.values(ACCION));
const FECHA_MAXIMA_MS = Date.UTC(2100, 0, 1);
const FORMATO = /^([a-z]{2,10})(?::([0-9a-f-]{36}):([0-9a-z]{1,12}))?$/;

/** `marca` ata el botón a lo que la persona vio: si eso cambió, el botón ya no sirve. */
export function accionSobre(codigo: CodigoAccion, id: string, marca: string): string {
  return `${codigo}:${id}:${marca}`;
}

export interface AccionLeida {
  readonly codigo: CodigoAccion;
  readonly id: string;
  readonly marca: string;
}

export function leerAccion(datos: string): AccionLeida | null {
  const [, codigo, id = '', marca = ''] = FORMATO.exec(datos) ?? [];
  if (!codigo || !CODIGOS.has(codigo)) return null;
  return { codigo: codigo as CodigoAccion, id, marca };
}

/** Cambia si el taller corrige la descripción o el valor del repuesto. */
export function marcaDeRepuesto(descripcion: string, total: number): string {
  return createHash('sha256')
    .update(`${descripcion}|${total.toFixed(2)}`)
    .digest('hex')
    .slice(0, 10);
}

/** Un instante al minuto, en base 36 para que quepa en el botón. */
export function marcaDeInstante(instante: Date): string {
  return Math.floor(instante.getTime() / 60_000).toString(36);
}

/** Null si la marca no es una fecha: el texto de un botón se puede falsificar. */
export function instanteDeMarca(marca: string): Date | null {
  const instante = new Date(Number.parseInt(marca, 36) * 60_000);
  return instante.getTime() < FECHA_MAXIMA_MS ? instante : null;
}
