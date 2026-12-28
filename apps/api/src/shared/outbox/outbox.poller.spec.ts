import { Logger } from '@nestjs/common';
import type { Env } from '../infrastructure/config/env.js';
import type { OutboxDispatcher } from './outbox.dispatcher.js';
import { OutboxPoller } from './outbox.poller.js';

function poller(pollMs: number, dispatchBatch: () => Promise<number>) {
  const env = { OUTBOX_POLL_MS: pollMs } as Env;
  const dispatcher = { dispatchBatch: vi.fn(dispatchBatch) };
  return { poller: new OutboxPoller(env, dispatcher as unknown as OutboxDispatcher), dispatcher };
}

describe('OutboxPoller', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('no arranca con OUTBOX_POLL_MS en 0', async () => {
    const { poller: p, dispatcher } = poller(0, async () => 0);

    p.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(dispatcher.dispatchBatch).not.toHaveBeenCalled();
  });

  it('despacha en cada intervalo y se detiene al apagar', async () => {
    const { poller: p, dispatcher } = poller(1000, async () => 0);

    p.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(3000);
    p.onApplicationShutdown();
    await vi.advanceTimersByTimeAsync(3000);

    expect(dispatcher.dispatchBatch).toHaveBeenCalledTimes(3);
  });

  it('no superpone lotes si el anterior sigue corriendo', async () => {
    const { poller: p, dispatcher } = poller(
      1000,
      () => new Promise((resolve) => setTimeout(() => resolve(0), 2500)),
    );

    p.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(3000);
    p.onApplicationShutdown();

    expect(dispatcher.dispatchBatch).toHaveBeenCalledTimes(1);
  });

  it('registra el error y sigue con el siguiente intervalo', async () => {
    const logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    let calls = 0;
    const { poller: p, dispatcher } = poller(1000, async () => {
      calls++;
      if (calls === 1) throw new Error('base caída');
      return 0;
    });

    p.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(2000);
    p.onApplicationShutdown();

    expect(logError).toHaveBeenCalledWith(expect.stringContaining('base caída'));
    expect(dispatcher.dispatchBatch).toHaveBeenCalledTimes(2);
  });
});
