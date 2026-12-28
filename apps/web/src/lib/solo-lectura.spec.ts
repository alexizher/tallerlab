import { describe, expect, it, vi } from 'vitest';
import { avisarSoloLectura, estaEnSoloLectura, suscribirSoloLectura } from './solo-lectura';

describe('aviso de solo lectura', () => {
  it('empieza apagado, se enciende al avisar y notifica a quien escucha', () => {
    const oyente = vi.fn();
    const baja = suscribirSoloLectura(oyente);
    expect(estaEnSoloLectura()).toBe(false);

    avisarSoloLectura();

    expect(estaEnSoloLectura()).toBe(true);
    expect(oyente).toHaveBeenCalledTimes(1);
    baja();
  });

  it('avisar otra vez no repite la notificación', () => {
    const oyente = vi.fn();
    const baja = suscribirSoloLectura(oyente);

    avisarSoloLectura();

    expect(oyente).not.toHaveBeenCalled();
    baja();
  });
});
