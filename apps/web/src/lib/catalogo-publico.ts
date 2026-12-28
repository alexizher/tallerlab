import { type CatalogoPublico, catalogoPublico } from '@tallerlab/contracts';
import { headers } from 'next/headers';
import { cache } from 'react';
import { reenviarAApi } from './proxy-api';

const LIMITE_MS = 5000;

const conLimite: typeof fetch = (destino, opciones) =>
  fetch(destino, { ...opciones, signal: AbortSignal.timeout(LIMITE_MS) });

/**
 * Planes y prueba vigentes, leídos en el servidor una vez por petición. Pasa por el mismo
 * proxy que el navegador para que el límite de peticiones cuente por visitante. Null si la
 * API no responde: la página lo dice en vez de mostrar precios viejos.
 */
export const leerCatalogoPublico = cache(async (): Promise<CatalogoPublico | null> => {
  const entrantes = await headers();
  const cabeceras = new Headers({ host: entrantes.get('host') ?? '' });
  for (const nombre of ['x-real-ip', 'x-forwarded-for']) {
    const valor = entrantes.get(nombre);
    if (valor) cabeceras.set(nombre, valor);
  }
  const respuesta = await reenviarAApi(
    new Request('http://interno/api/plataforma/catalogo', { headers: cabeceras }),
    process.env.API_URL ?? 'http://localhost:3000',
    conLimite,
    process.env.PROXY_SECRETO,
  );
  if (!respuesta.ok) return null;
  const datos = catalogoPublico.safeParse(await respuesta.json());
  if (!datos.success) console.error('[catalogo] respuesta inesperada', datos.error.issues);
  return datos.success ? datos.data : null;
});
