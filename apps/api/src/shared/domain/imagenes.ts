import type { ArchivoGuardado } from './almacen.js';
import type { Result } from './result.js';

/** Tamaño máximo de una foto o comprobante que se sube. */
export const MAX_BYTES_IMAGEN = 5 * 1024 * 1024;

export type ErrorImagen = 'IMAGEN_MUY_GRANDE' | 'NO_ES_IMAGEN';

export interface OpcionesImagen {
  readonly formato: 'png' | 'webp';
  readonly maxLado: number;
  /** Si trae un QR, deja solo el QR: los exportados del banco traen mucho texto alrededor. */
  readonly recortarQr?: boolean;
}

export interface ProcesadorImagenes {
  /** Valida la imagen por su contenido, la reduce y la recodifica sin metadatos. */
  normalizar(
    bytes: Buffer,
    opciones: OpcionesImagen,
  ): Promise<Result<ArchivoGuardado, ErrorImagen>>;
}

export const PROCESADOR_IMAGENES = Symbol('ProcesadorImagenes');
