/**
 * Las fotos del celular pesan 3 a 4 MB y el servidor del front corta toda petición de más de 4,5 MB.
 * Reducidas a 1600 px en JPEG quedan en unos 300 KB y siguen sirviendo de evidencia.
 */
export const LADO_MAXIMO = 1600;
const CALIDAD_JPEG = 0.8;

export function medidaReducida(ancho: number, alto: number): { ancho: number; alto: number } {
  const escala = Math.min(1, LADO_MAXIMO / Math.max(ancho, alto));
  return { ancho: Math.round(ancho * escala), alto: Math.round(alto * escala) };
}

/** Devuelve la foto reducida en JPEG. Si no es imagen o el navegador no puede, la deja igual. */
export async function reducirImagen(archivo: File): Promise<File> {
  if (!archivo.type.startsWith('image/')) return archivo;
  try {
    const imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
    const { ancho, alto } = medidaReducida(imagen.width, imagen.height);
    const lienzo = document.createElement('canvas');
    lienzo.width = ancho;
    lienzo.height = alto;
    lienzo.getContext('2d')?.drawImage(imagen, 0, 0, ancho, alto);
    imagen.close();
    const blob = await new Promise<Blob | null>((listo) =>
      lienzo.toBlob(listo, 'image/jpeg', CALIDAD_JPEG),
    );
    if (!blob || blob.size >= archivo.size) return archivo;
    return new File([blob], archivo.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return archivo;
  }
}

export const reducirImagenes = (archivos: readonly File[]): Promise<File[]> =>
  Promise.all(archivos.map(reducirImagen));
