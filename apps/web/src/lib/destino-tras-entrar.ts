import { pendienteGuardada } from './reserva-pendiente';

const CLAVE = 'tallerlab.pagina-pendiente';

/** Solo páginas propias del cliente: lo guardado nunca puede llevar a otro sitio. */
const PAGINA_CLIENTE = /^\/mi-moto(\/[\w-]+)*(#[\w-]+)?$/;

export const paginaValida = (ruta: string | null): string | null =>
  ruta && PAGINA_CLIENTE.test(ruta) ? ruta : null;

/** El cliente abrió un enlace sin sesión, por ejemplo el del recibo: se recuerda para volver. */
export function recordarPagina(ruta: string): void {
  if (paginaValida(ruta)) sessionStorage.setItem(CLAVE, ruta);
}

/** A dónde va el cliente al entrar: a su reserva a medias, a la página que abrió o al inicio. */
export function destinoTrasEntrar(): string {
  const pagina = paginaValida(sessionStorage.getItem(CLAVE));
  sessionStorage.removeItem(CLAVE);
  return pendienteGuardada() ? '/reservar' : (pagina ?? '/mi-moto');
}
