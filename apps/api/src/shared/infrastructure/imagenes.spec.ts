import sharp from 'sharp';
import { MAX_BYTES_IMAGEN, SharpProcesador } from './imagenes.js';

const procesador = new SharpProcesador();

function jpegConGps(): Promise<Buffer> {
  return sharp({ create: { width: 2000, height: 1000, channels: 3, background: '#f5c400' } })
    .jpeg()
    .withExif({ IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '6/1 15/1 0/1' } })
    .toBuffer();
}

describe('SharpProcesador', () => {
  it('reduce, recodifica y quita los metadatos EXIF', async () => {
    const original = await jpegConGps();
    expect((await sharp(original).metadata()).exif).toBeDefined();

    const resultado = await procesador.normalizar(original, { formato: 'png', maxLado: 1024 });

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    const meta = await sharp(resultado.value.bytes).metadata();
    expect(meta).toMatchObject({ format: 'png', width: 1024, height: 512 });
    expect(meta.exif).toBeUndefined();
    expect(resultado.value.contentType).toBe('image/png');
  });

  it('puede entregar WebP y no agranda imágenes pequeñas', async () => {
    const pequena = await sharp({
      create: { width: 200, height: 100, channels: 3, background: '#000' },
    })
      .png()
      .toBuffer();

    const resultado = await procesador.normalizar(pequena, { formato: 'webp', maxLado: 1024 });

    expect(resultado.ok && (await sharp(resultado.value.bytes).metadata())).toMatchObject({
      format: 'webp',
      width: 200,
    });
  });

  it('rechaza archivos que no son imagen aunque digan serlo', async () => {
    const falso = Buffer.from('%PDF-1.7 esto no es una foto');

    expect(await procesador.normalizar(falso, { formato: 'png', maxLado: 100 })).toEqual({
      ok: false,
      error: 'NO_ES_IMAGEN',
    });
  });

  it('rechaza archivos de más de 5 MB', async () => {
    expect(
      await procesador.normalizar(Buffer.alloc(MAX_BYTES_IMAGEN + 1), {
        formato: 'png',
        maxLado: 1,
      }),
    ).toEqual({ ok: false, error: 'IMAGEN_MUY_GRANDE' });
  });
});
