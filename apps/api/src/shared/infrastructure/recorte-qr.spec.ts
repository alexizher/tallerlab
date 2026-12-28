import QRCode from 'qrcode';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { SharpProcesador } from './imagenes.js';
import { ubicarQr } from './recorte-qr.js';

/** Un exportado del banco: QR pequeño en medio de una imagen alta y blanca. */
async function exportadoDelBanco(): Promise<Buffer> {
  const qr = await QRCode.toBuffer('llave-breb-del-taller', { width: 300, margin: 0 });
  return sharp({ create: { width: 600, height: 1800, channels: 3, background: '#fff' } })
    .composite([{ input: qr, left: 150, top: 900 }])
    .png()
    .toBuffer();
}

describe('recorte del QR', () => {
  it('ubica el QR y deja un margen alrededor', async () => {
    const recorte = await ubicarQr(await exportadoDelBanco());

    expect(recorte).not.toBeNull();
    expect(recorte!.left).toBeLessThan(150);
    expect(recorte!.top).toBeLessThan(900);
    expect(recorte!.left + recorte!.width).toBeGreaterThan(450);
    expect(recorte!.top + recorte!.height).toBeGreaterThan(1200);
    expect(recorte!.height).toBeLessThan(500);
  });

  it('sin QR no recorta nada', async () => {
    const blanca = await sharp({
      create: { width: 400, height: 800, channels: 3, background: '#fff' },
    })
      .png()
      .toBuffer();
    expect(await ubicarQr(blanca)).toBeNull();
  });

  it('el QR guardado queda casi cuadrado y se sigue leyendo', async () => {
    const resultado = await new SharpProcesador().normalizar(await exportadoDelBanco(), {
      formato: 'png',
      maxLado: 1024,
      recortarQr: true,
    });

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    const { width = 0, height = 0 } = await sharp(resultado.value.bytes).metadata();
    expect(Math.abs(width - height)).toBeLessThan(10);
    expect(await ubicarQr(resultado.value.bytes)).not.toBeNull();
  });
});

describe('tope de píxeles', () => {
  it('rechaza una imagen que al descomprimirse pasa el tope', async () => {
    const gigante = await sharp({
      create: { width: 8000, height: 8000, channels: 3, background: '#fff' },
    })
      .png({ compressionLevel: 9 })
      .toBuffer();

    const resultado = await new SharpProcesador().normalizar(gigante, {
      formato: 'png',
      maxLado: 1024,
      recortarQr: true,
    });

    expect(resultado).toMatchObject({ ok: false, error: 'NO_ES_IMAGEN' });
  });
});
