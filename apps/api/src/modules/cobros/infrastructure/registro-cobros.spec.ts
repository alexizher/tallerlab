import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { registrarCobro } from './registro-cobros.js';

describe('registrarCobro', () => {
  afterEach(() => vi.restoreAllMocks());

  it('anota la factura de TallerLab', () => {
    const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    registrarCobro('iniciado', { bill: 'TLB-6ba93dac-c7a1d079', valorCop: 119_000 });
    expect(log).toHaveBeenCalledWith(
      expect.objectContaining({ paso: 'iniciado', bill: 'TLB-6ba93dac-c7a1d079' }),
    );
  });

  it('no copia una factura ajena y avisa de los pasos que fallan', () => {
    const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    registrarCobro('confirmacion-rechazada', { bill: 'texto\nde otra persona', motivo: 'Firma' });
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({ bill: 'desconocida', motivo: 'Firma' }),
    );
  });
});
