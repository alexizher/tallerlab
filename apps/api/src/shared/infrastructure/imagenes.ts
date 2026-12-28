import { Injectable } from '@nestjs/common';
import sharp from 'sharp';
import { ubicarQr } from './recorte-qr.js';
import {
  type ArchivoGuardado,
  type ErrorImagen,
  MAX_BYTES_IMAGEN,
  type OpcionesImagen,
  type ProcesadorImagenes,
  Result,
} from '../domain/index.js';

export { MAX_BYTES_IMAGEN } from '../domain/index.js';
/** Tope de píxeles: un archivo de 5 MB puede declarar una imagen gigante al descomprimir. */
export const MAX_PIXELES = 50_000_000;
const FORMATOS_ACEPTADOS = new Set(['jpeg', 'png', 'webp', 'heif']);

/**
 * Lee la imagen por su contenido real (no por la extensión ni el tipo que
 * declara el navegador) y la vuelve a codificar: así se descartan los
 * metadatos EXIF, incluida la ubicación GPS de las fotos del celular.
 */
@Injectable()
export class SharpProcesador implements ProcesadorImagenes {
  async normalizar(
    bytes: Buffer,
    opciones: OpcionesImagen,
  ): Promise<Result<ArchivoGuardado, ErrorImagen>> {
    if (bytes.length > MAX_BYTES_IMAGEN) return Result.fail('IMAGEN_MUY_GRANDE');
    try {
      const { format } = await sharp(bytes, { limitInputPixels: MAX_PIXELES }).metadata();
      if (!format || !FORMATOS_ACEPTADOS.has(format)) return Result.fail('NO_ES_IMAGEN');
      const recorte = opciones.recortarQr ? await ubicarQr(bytes) : null;
      // rotate antes de extract: el recorte se mide sobre la imagen ya derecha.
      const base = sharp(bytes, { limitInputPixels: MAX_PIXELES }).rotate();
      const salida = (recorte ? base.extract(recorte) : base).resize({
        width: opciones.maxLado,
        height: opciones.maxLado,
        fit: 'inside',
        withoutEnlargement: true,
      });
      const procesada =
        opciones.formato === 'png'
          ? await salida.png().toBuffer()
          : await salida.webp({ quality: 82 }).toBuffer();
      return Result.ok({ bytes: procesada, contentType: `image/${opciones.formato}` });
    } catch {
      return Result.fail('NO_ES_IMAGEN');
    }
  }
}
