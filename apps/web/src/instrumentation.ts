import { rutaSinDatos, textoSinDatos } from '@tallerlab/contracts';
import type { Instrumentation } from 'next';

/** Los errores al armar una página en el servidor salen en el mismo formato que los de la API. */
export const onRequestError: Instrumentation.onRequestError = (error, peticion) => {
  const pila = error instanceof Error ? (error.stack ?? error.message) : String(error);
  console.error(
    JSON.stringify({
      evento: 'error-servidor-web',
      pagina: rutaSinDatos(peticion.path),
      pila: textoSinDatos(pila),
    }),
  );
};
