import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AVISO_TRAS_MS, hayPeticionesLentas, vigilarPeticion } from './espera-api';

describe('aviso de aplicación iniciando', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('una respuesta rápida no muestra el aviso', () => {
    const terminar = vigilarPeticion();
    vi.advanceTimersByTime(AVISO_TRAS_MS - 1);
    terminar();
    vi.advanceTimersByTime(AVISO_TRAS_MS);
    expect(hayPeticionesLentas()).toBe(false);
  });

  it('se muestra mientras la respuesta tarda y se quita al llegar la última', () => {
    const primera = vigilarPeticion();
    const segunda = vigilarPeticion();
    vi.advanceTimersByTime(AVISO_TRAS_MS);
    expect(hayPeticionesLentas()).toBe(true);

    primera();
    expect(hayPeticionesLentas()).toBe(true);
    segunda();
    expect(hayPeticionesLentas()).toBe(false);
  });
});
