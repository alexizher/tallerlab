import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { ZXING_WASM_SHA256 } from 'barcode-detector/ponyfill';
import { describe, expect, it } from 'vitest';

describe('lector de códigos en WebAssembly', () => {
  it('public/zxing tiene el mismo .wasm que la versión instalada de la librería', () => {
    const archivo = readFileSync(
      new URL('../../../public/zxing/zxing_reader.wasm', import.meta.url),
    );
    expect(createHash('sha256').update(archivo).digest('hex')).toBe(ZXING_WASM_SHA256);
  });
});
