import type { Instalacion, MotoParaCalculo, VidaUtil } from './predictivo.js';
export {
  TAREA_DIARIA_REPOSITORIO,
  type TareaDiariaRepositorio,
} from '../../../shared/domain/tarea-diaria.js';

export type TipoAviso = 'REPUESTO' | 'SOAT' | 'TECNOMECANICA' | 'KM' | 'REGRESO';

export interface MotoARevisar extends MotoParaCalculo {
  readonly id: string;
  readonly venceSoat: string | null;
  readonly venceTecnomecanica: string | null;
  readonly instalados: readonly (Instalacion &
    VidaUtil & { readonly id: string; readonly repuesto: string })[];
  /** Servicios que dejaron dicho cuándo volver y no se han cumplido. */
  readonly regresos: readonly (Instalacion &
    VidaUtil & { readonly id: string; readonly servicio: string; readonly sinCosto: boolean })[];
}

export interface AvisoNuevo {
  readonly motoId: string;
  readonly clave: string;
  readonly tipo: TipoAviso;
  /** Nombre del repuesto, o fecha de vencimiento AAAA-MM-DD. */
  readonly detalle: string;
  readonly dias: number;
}

export interface MantenimientoRepositorio {
  /**
   * Motos de clientes activos con repuestos por cambiar, documentos con fecha
   * o km anotado antes de `kmAntesDe`.
   */
  motosARevisar(kmAntesDe: Date): Promise<readonly MotoARevisar[]>;
  /** Último envío de cada clave de esas motos. */
  ultimosAvisos(motoIds: readonly string[]): Promise<ReadonlyMap<string, Date>>;
  /** Guarda los avisos y sus eventos en una transacción. */
  registrar(avisos: readonly AvisoNuevo[], en: Date): Promise<void>;
}

export const MANTENIMIENTO_REPOSITORIO = Symbol('MantenimientoRepositorio');
