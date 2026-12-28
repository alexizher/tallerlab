import { CABECERA_VISITA, rutaSinDatos } from '@tallerlab/contracts';

/**
 * Reenvía /api/* a la API. El navegador solo habla con el dominio del front, así la
 * cookie de sesión (SameSite=Strict) sirve igual en local, preview y producción.
 */

const PREFIJO = '/api';

/** Cabeceras que describen la conexión con el front, no la petición a la API. */
const CABECERAS_DE_SALIDA_IGNORADAS = [
  'host',
  'connection',
  'content-length',
  'accept-encoding',
  // Solo las pone este proxy: lo que mande el navegador en ellas se descarta.
  'x-cliente-ip',
  'x-proxy-secreto',
  'x-taller',
];

/** Dominio bajo el que viven los talleres, si la variable DOMINIO_BASE no dice otro. */
export const DOMINIO_BASE_LOCAL = 'localhost';

/** Un taller por subdominio: una etiqueta de letras minúsculas, números y guiones. */
const SLUG = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;

/**
 * Taller del subdominio: `taller-demo` en `taller-demo.localhost:3001` o `taller-demo.tallerlab.example`.
 * `dominiosBase` admite varios (`localhost,tallerlab.example`). Sin subdominio devuelve null.
 */
export function tallerDelHost(
  host: string | null,
  dominiosBase: string | undefined = DOMINIO_BASE_LOCAL,
): string | null {
  if (!host) return null;
  const nombre = host.split(':')[0]!.trim().toLowerCase();
  for (const base of dominiosBase.split(',').map((d) => d.trim().toLowerCase())) {
    if (!base || !nombre.endsWith(`.${base}`)) continue;
    const slug = nombre.slice(0, -(base.length + 1));
    return SLUG.test(slug) ? slug : null;
  }
  return null;
}

export function esDominioRaiz(
  host: string | null,
  dominiosBase: string = DOMINIO_BASE_LOCAL,
): boolean {
  const nombre = host?.split(':')[0]?.trim().toLowerCase();
  return Boolean(
    nombre && dominiosBase.split(',').some((base) => base.trim().toLowerCase() === nombre),
  );
}

/** fetch ya descomprime el cuerpo, así que su codificación y largo originales no aplican. */
const CABECERAS_DE_RESPUESTA_IGNORADAS = [
  'content-encoding',
  'content-length',
  'transfer-encoding',
];

const METODOS_SIN_CUERPO = new Set(['GET', 'HEAD']);

export async function reenviarAApi(
  peticion: Request,
  urlApi: string,
  hacerFetch: typeof fetch = fetch,
  secreto: string | undefined = undefined,
  dominiosBase: string | undefined = undefined,
): Promise<Response> {
  const destino = construirDestino(peticion.url, urlApi);
  const conCuerpo = !METODOS_SIN_CUERPO.has(peticion.method);

  try {
    const respuesta = await hacerFetch(destino, {
      method: peticion.method,
      headers: conTaller(
        conIpDelCliente(
          sinCabeceras(peticion.headers, CABECERAS_DE_SALIDA_IGNORADAS),
          peticion.headers,
          secreto,
        ),
        peticion.headers,
        dominiosBase,
      ),
      body: conCuerpo ? await peticion.arrayBuffer() : undefined,
      redirect: 'manual',
      cache: 'no-store',
    });
    return new Response(respuesta.body, {
      status: respuesta.status,
      statusText: respuesta.statusText,
      headers: sinCabeceras(respuesta.headers, CABECERAS_DE_RESPUESTA_IGNORADAS),
    });
  } catch (error: unknown) {
    console.error(
      JSON.stringify({
        evento: 'error-proxy',
        taller: tallerDelHost(peticion.headers.get('host'), dominiosBase) ?? undefined,
        visita: peticion.headers.get(CABECERA_VISITA) ?? undefined,
        metodo: peticion.method,
        ruta: rutaSinDatos(destino.pathname),
        mensaje: `La API no respondió: ${error instanceof Error ? error.message : String(error)}`,
        causa: error instanceof Error ? String(error.cause) : undefined,
      }),
    );
    return Response.json({ message: 'La API no responde' }, { status: 502 });
  }
}

function construirDestino(urlPeticion: string, urlApi: string): URL {
  const origen = new URL(urlPeticion);
  const ruta = origen.pathname.startsWith(PREFIJO)
    ? origen.pathname.slice(PREFIJO.length)
    : origen.pathname;
  const base = urlApi.endsWith('/') ? urlApi.slice(0, -1) : urlApi;
  return new URL(`${base}${ruta || '/'}${origen.search}`);
}

function sinCabeceras(cabeceras: Headers, ignoradas: readonly string[]): Headers {
  const copia = new Headers(cabeceras);
  for (const nombre of ignoradas) copia.delete(nombre);
  return copia;
}

/**
 * el servidor del front pone la IP real del navegador en x-real-ip (y la sobrescribe si el cliente la
 * manda). Sin esto la API vería la IP del proxy para todos y el límite de intentos sería
 * uno solo para todo el mundo. El secreto le prueba a la API que la cabecera viene de aquí.
 */
function conIpDelCliente(salida: Headers, entrada: Headers, secreto: string | undefined): Headers {
  const ip = entrada.get('x-real-ip') ?? entrada.get('x-forwarded-for')?.split(',')[0]?.trim();
  if (!secreto || !ip) return salida;
  salida.set('x-cliente-ip', ip);
  salida.set('x-proxy-secreto', secreto);
  return salida;
}

/**
 * El taller sale solo de la cabecera host, nunca de lo que mande el cliente (X-Taller ya se
 * descartó arriba y x-forwarded-host llega tal cual por el proxy externo). Sin subdominio válido la API responde TALLER_NO_EXISTE.
 */
function conTaller(salida: Headers, entrada: Headers, dominiosBase: string | undefined): Headers {
  const host = entrada.get('host');
  const slug = tallerDelHost(host, dominiosBase);
  if (slug) salida.set('x-taller', slug);
  return salida;
}
