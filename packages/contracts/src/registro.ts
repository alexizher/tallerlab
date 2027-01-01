import { z } from 'zod';

/** Une lo que hace una persona en una pestaña, tenga o no sesión. */
export const CABECERA_VISITA = 'x-visita';
/** Identifica una petición en el registro. La API la devuelve en cada respuesta. */
export const CABECERA_PETICION = 'x-peticion-id';

const RUTAS_CON_TOKEN = /^\/(calificar|cotizacion|m)\/.+$/;
const LARGO_DE_ID = 24;

/** La ruta sin consulta, identificadores ni tokens: sirve para agrupar y no guarda accesos. */
export function rutaSinDatos(ruta: string): string {
  const [camino = ''] = ruta.split(/[?#]/);
  if (RUTAS_CON_TOKEN.test(camino)) return camino.replace(RUTAS_CON_TOKEN, '/$1/:token');
  return camino
    .split('/')
    .map((parte) => (parte.length > LARGO_DE_ID || /\d/.test(parte) ? ':id' : parte))
    .join('/');
}

/**
 * Quita de un mensaje de error los correos, teléfonos, tokens y enlaces privados. El patrón de
 * correo lleva topes: el texto puede venir de cualquiera y sin ellos tardaría de más.
 */
export function textoSinDatos(texto: string): string {
  return texto
    .replace(/(https?:\/\/[^\s/)'"]+)(\/[^\s)'"]*)/g, (url, origen: string, ruta: string) =>
      ruta.startsWith('/_next/') ? url : `${origen}${rutaSinDatos(ruta)}`,
    )
    .replace(/[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){0,8}\.[a-z]{2,24}/gi, '[correo]')
    .replace(/(?<![\w-])[\w-]{32,}(?![\w-])/g, '[token]')
    .replace(/(?<!\w)\+?\d(?:[ .-]?\d){6,}(?!\w)/g, '[número]');
}

const MAX_MENSAJE = 500;
const MAX_PILA = 4000;
const MAX_ENTRADA = 20_000;

/** Un terminal obedece los caracteres de control: en el registro quedan como espacios. */
const sinControl = (valor: string): string => valor.replace(/\p{Cc}/gu, ' ');

/** Un CVC o un vencimiento son muy cortos para reconocerlos: en un rechazo se tapa cada dígito. */
export const sinDigitos = (valor: string): string => valor.replace(/\d/g, '#');

const texto = (largo: number, limpiar: (valor: string) => string) =>
  z
    .string()
    .max(MAX_ENTRADA)
    .transform((valor) => limpiar(textoSinDatos(valor)).slice(0, largo));

const base = {
  visita: z.uuid(),
  pagina: z
    .string()
    .startsWith('/')
    .max(500)
    .transform((ruta) => sinControl(rutaSinDatos(ruta))),
};

/** Lo que el navegador le cuenta al registro: qué página se abrió, qué falló o qué tarjeta no pasó. */
export const eventoWeb = z.discriminatedUnion('tipo', [
  z.object({ ...base, tipo: z.literal('pagina') }),
  z.object({
    ...base,
    tipo: z.literal('tarjeta-rechazada'),
    motivo: texto(MAX_MENSAJE, (motivo) => sinControl(sinDigitos(motivo))),
  }),
  z.object({
    ...base,
    tipo: z.literal('error'),
    mensaje: texto(MAX_MENSAJE, sinControl),
    pila: texto(MAX_PILA, (pila) => pila.split('\n').map(sinControl).join('\n')).optional(),
  }),
]);
export type EventoWeb = z.input<typeof eventoWeb>;
