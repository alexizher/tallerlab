import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

interface EventoWorker {
  data: { json(): object };
  waitUntil(p: Promise<unknown>): void;
}

describe('insignia en segundo plano', () => {
  it('consulta el contador sin ventanas y actualiza o limpia la insignia', async () => {
    const handlers = new Map<string, (e: EventoWorker) => void>();
    const setAppBadge = vi.fn().mockResolvedValue(undefined);
    const clearAppBadge = vi.fn().mockResolvedValue(undefined);
    let total = 5;
    const fetch = vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ total }) }));
    const self = {
      addEventListener: (tipo: string, fn: (e: EventoWorker) => void) => handlers.set(tipo, fn),
      navigator: { setAppBadge, clearAppBadge },
      registration: { showNotification: vi.fn().mockResolvedValue(undefined) },
      clients: { matchAll: async () => [] },
    };
    runInNewContext(readFileSync(new URL('../../public/sw.js', import.meta.url), 'utf8'), {
      self,
      fetch,
    });
    let espera = Promise.resolve<unknown>(undefined);
    const evento = {
      data: { json: () => ({ titulo: 'Aviso' }) },
      waitUntil: (p: Promise<unknown>) => {
        espera = p;
      },
    };
    handlers.get('push')!(evento);
    await espera;
    expect(fetch).toHaveBeenCalledWith(
      '/api/notificaciones/pendientes/app',
      expect.objectContaining({ credentials: 'same-origin', cache: 'no-store' }),
    );
    expect(setAppBadge).toHaveBeenCalledWith(5);
    total = 0;
    handlers.get('push')!(evento);
    await espera;
    expect(clearAppBadge).toHaveBeenCalledTimes(1);
  });
});
