import type { ArchivoGuardado } from './almacen.js';
import { type ErrorImagen, MAX_BYTES_IMAGEN, type ProcesadorImagenes } from './imagenes.js';
import { Result } from './result.js';

const FIRMA_PDF = Buffer.from('%PDF-');

/** PDF por su firma de bytes, o imagen recodificada sin metadatos. */
export async function comprobanteValido(
  imagenes: ProcesadorImagenes,
  bytes: Buffer,
): Promise<Result<ArchivoGuardado, ErrorImagen>> {
  if (bytes.length > MAX_BYTES_IMAGEN) return Result.fail('IMAGEN_MUY_GRANDE');
  if (bytes.subarray(0, FIRMA_PDF.length).equals(FIRMA_PDF)) {
    return Result.ok({ bytes, contentType: 'application/pdf' });
  }
  return imagenes.normalizar(bytes, { formato: 'webp', maxLado: 2000 });
}

export function extensionDelComprobante(archivo: ArchivoGuardado): 'pdf' | 'webp' {
  return archivo.contentType === 'application/pdf' ? 'pdf' : 'webp';
}
