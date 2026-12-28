import { ApiError, createApiClient } from './api-client.js';
import { healthResponse } from './health.js';

function fakeFetch(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

describe('createApiClient', () => {
  it('devuelve la respuesta validada', async () => {
    const fetchFn = fakeFetch(200, {
      status: 'ok',
      database: 'ok',
      version: 'dev',
      commit: 'local',
    });
    const api = createApiClient('http://api.test', fetchFn);

    await expect(api.get('/health', healthResponse)).resolves.toEqual({
      status: 'ok',
      database: 'ok',
      version: 'dev',
      commit: 'local',
    });
    expect(fetchFn).toHaveBeenCalledWith(
      new URL('http://api.test/health'),
      expect.objectContaining({ method: 'GET', credentials: 'include' }),
    );
  });

  it('envía JSON en los POST', async () => {
    const fetchFn = fakeFetch(200, {
      status: 'ok',
      database: 'ok',
      version: 'dev',
      commit: 'local',
    });
    const api = createApiClient('http://api.test', fetchFn);

    await api.post('/algo', { placa: 'ABC12D' }, healthResponse);

    expect(fetchFn).toHaveBeenCalledWith(
      expect.any(URL),
      expect.objectContaining({
        method: 'POST',
        body: '{"placa":"ABC12D"}',
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  });

  it('lanza ApiError con el estado y el cuerpo si la API falla', async () => {
    const api = createApiClient('http://api.test', fakeFetch(503, { database: 'unreachable' }));

    await expect(api.get('/health', healthResponse)).rejects.toMatchObject({
      name: 'ApiError',
      status: 503,
      body: { database: 'unreachable' },
    });
  });

  it('lanza ApiError aunque la respuesta de error no sea JSON', async () => {
    const fetchFn = vi.fn(async () => new Response('<html>', { status: 502 }));
    const api = createApiClient('http://api.test', fetchFn);

    const error = await api.get('/health', healthResponse).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 502, body: null });
  });

  it('rechaza una respuesta que no cumple el contrato', async () => {
    const api = createApiClient('http://api.test', fakeFetch(200, { status: 'raro' }));

    await expect(api.get('/health', healthResponse)).rejects.toThrow();
  });
});
