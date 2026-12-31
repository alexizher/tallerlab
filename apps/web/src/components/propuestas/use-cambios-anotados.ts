import { type CambioAnotado, cambioAnotado } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { useSesion } from '@/lib/sesion';

/** Lo que el taller anotó al poner cada pieza. null mientras carga o si no se pudo consultar. */
export function useCambiosAnotados(motoId: string): readonly CambioAnotado[] | null {
  const { api } = useSesion();
  const [anotados, setAnotados] = useState<readonly CambioAnotado[] | null>(null);

  useEffect(() => {
    let vigente = true;
    api(`/motos/${motoId}/cambios-anotados`, z.array(cambioAnotado)).then(
      (lista) => vigente && setAnotados(lista),
      () => undefined,
    );
    return () => {
      vigente = false;
    };
  }, [api, motoId]);

  return anotados;
}
