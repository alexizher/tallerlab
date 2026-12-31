import type { FotosInstalacion, MomentoFoto } from '@tallerlab/contracts';
import type { FotoPropuesta } from './puertos.js';

export interface NuevaFotoInstalacion {
  readonly ordenId: string;
  readonly lineaId: string;
  readonly momento: MomentoFoto;
  readonly foto: FotoPropuesta;
  readonly autorId: string;
}

export interface FotosInstalacionRepositorio {
  listar(ordenId: string): Promise<readonly FotosInstalacion[]>;
  esRepuestoDeLaOrden(ordenId: string, lineaId: string): Promise<boolean>;
  /**
   * Guarda la foto o reemplaza la que había, y devuelve la clave anterior para borrar el archivo.
   * Bloquea la orden: si la moto se entrega al mismo tiempo, la foto ya no entra.
   */
  guardar(
    nueva: NuevaFotoInstalacion,
  ): Promise<{ readonly anterior: string | null } | 'NO_EXISTE' | 'ORDEN_CERRADA'>;
  clave(ordenId: string, lineaId: string, momento: MomentoFoto): Promise<string | null>;
}

export const FOTOS_INSTALACION = Symbol('FotosInstalacion');

/** Al entregar, las fotos quedan fijas: son el respaldo de un reclamo de garantía. */
export const ESTADOS_CON_FOTOS_FIJAS = ['ENTREGADA', 'CANCELADA'] as const;
