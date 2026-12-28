import type { z } from 'zod';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`La API respondió ${status}`);
    this.name = 'ApiError';
  }
}

export interface ApiClient {
  get<S extends z.ZodType>(path: string, schema: S): Promise<z.infer<S>>;
  post<S extends z.ZodType>(path: string, body: unknown, schema: S): Promise<z.infer<S>>;
}

/**
 * Cliente HTTP que valida cada respuesta con su esquema Zod.
 * Una respuesta que no cumple el contrato es un error, no un dato.
 */
export function createApiClient(baseUrl: string, fetchFn: typeof fetch = fetch): ApiClient {
  async function request<S extends z.ZodType>(
    method: string,
    path: string,
    schema: S,
    body?: unknown,
  ): Promise<z.infer<S>> {
    const init: RequestInit = {
      method,
      credentials: 'include',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    };
    if (body !== undefined) init.body = JSON.stringify(body);
    const response = await fetchFn(new URL(path, baseUrl), init);
    const data: unknown = await response.json().catch(() => null);
    if (!response.ok) throw new ApiError(response.status, data);
    return schema.parse(data);
  }

  return {
    get: (path, schema) => request('GET', path, schema),
    post: (path, body, schema) => request('POST', path, schema, body),
  };
}
