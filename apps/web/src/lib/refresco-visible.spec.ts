import { afterEach, describe, expect, it, vi } from 'vitest';
import { refrescarMientrasVisible } from './refresco-visible';

afterEach(() => vi.useRealTimers());

describe('refresco mientras la pestaña está visible', () => {
  it('refresca a los 15 s, pausa oculta, consulta al volver y libera eventos al salir', () => {
    vi.useFakeTimers();
    const documento = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    const actualizar = vi.fn();
    const detener = refrescarMientrasVisible(documento, actualizar);
    vi.advanceTimersByTime(14_999);
    expect(actualizar).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(actualizar).toHaveBeenCalledTimes(1);
    documento.visibilityState = 'hidden';
    documento.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(60_000);
    expect(actualizar).toHaveBeenCalledTimes(1);
    documento.visibilityState = 'visible';
    documento.dispatchEvent(new Event('visibilitychange'));
    expect(actualizar).toHaveBeenCalledTimes(2);
    detener();
    vi.advanceTimersByTime(60_000);
    documento.dispatchEvent(new Event('visibilitychange'));
    expect(actualizar).toHaveBeenCalledTimes(2);
  });
});
