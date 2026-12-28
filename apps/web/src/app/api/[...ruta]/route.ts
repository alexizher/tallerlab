import { reenviarAApi } from '@/lib/proxy-api';

/** Se lee en cada petición: cambiar la URL de la API no exige reconstruir el front. */
function reenviar(peticion: Request): Promise<Response> {
  return reenviarAApi(
    peticion,
    process.env.API_URL ?? 'http://localhost:3000',
    fetch,
    process.env.PROXY_SECRETO,
    process.env.DOMINIO_BASE,
  );
}

export const GET = reenviar;
export const POST = reenviar;
export const PUT = reenviar;
export const PATCH = reenviar;
export const DELETE = reenviar;
export const HEAD = reenviar;
export const OPTIONS = reenviar;
