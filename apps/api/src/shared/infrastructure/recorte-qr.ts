import jsqrModulo from 'jsqr';
import sharp from 'sharp';

// jsqr es CommonJS: en ESM la función llega como `default` del módulo.
type LectorQr = typeof import('jsqr').default;
const jsQR = (jsqrModulo as unknown as { default: LectorQr }).default;

/** Mismo tope que el procesador: no se decodifica una imagen gigante para buscar el QR. */
const MAX_PIXELES_QR = 50_000_000;

/** Lado con el que se busca el QR: basta para leerlo y no gasta memoria de más. */
const LADO_BUSQUEDA = 1000;
/** Margen blanco alrededor del QR, como fracción de su lado, para que el lector lo enfoque. */
const MARGEN = 0.12;

export interface Recorte {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Busca el QR dentro de la imagen (sobre una copia reducida y derecha) y devuelve el cuadro que lo contiene con
 * su margen, en píxeles de la imagen original. Null si no encuentra un QR legible.
 */
export async function ubicarQr(imagen: Buffer): Promise<Recorte | null> {
  const opciones = { limitInputPixels: MAX_PIXELES_QR };
  const { data, info } = await sharp(imagen, opciones)
    .rotate()
    .resize({
      width: LADO_BUSQUEDA,
      height: LADO_BUSQUEDA,
      fit: 'inside',
      withoutEnlargement: true,
    })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const qr = jsQR(new Uint8ClampedArray(data), info.width, info.height);
  if (!qr) return null;

  // Medidas de la imagen ya derecha: las orientaciones EXIF 5 a 8 cruzan ancho y alto.
  const meta = await sharp(imagen, opciones).metadata();
  const cruzada = (meta.orientation ?? 1) >= 5;
  const ancho = (cruzada ? meta.height : meta.width) ?? 0;
  const alto = (cruzada ? meta.width : meta.height) ?? 0;
  const escala = ancho / info.width;
  const esquinas = Object.values(qr.location).filter(
    (p): p is { x: number; y: number } => typeof p === 'object' && p !== null && 'x' in p,
  );
  const xs = esquinas.map((p) => p.x * escala);
  const ys = esquinas.map((p) => p.y * escala);
  const lado = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  const margen = lado * MARGEN;
  const left = Math.max(0, Math.floor(Math.min(...xs) - margen));
  const top = Math.max(0, Math.floor(Math.min(...ys) - margen));
  const right = Math.min(ancho, Math.ceil(Math.max(...xs) + margen));
  const bottom = Math.min(alto, Math.ceil(Math.max(...ys) + margen));
  return { left, top, width: right - left, height: bottom - top };
}
