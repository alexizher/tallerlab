import { type PiezasDeFicha, piezasDeFicha } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { useSesion } from '@/lib/sesion';

/** Lo que la ficha del modelo permite llenar. Es una ayuda: sin ficha o sin red queda en null. */
export function usePiezasDeFicha(motoId: string): PiezasDeFicha | null {
  const { api } = useSesion();
  const [piezas, setPiezas] = useState<PiezasDeFicha | null>(null);

  useEffect(() => {
    let vigente = true;
    api(`/catalogos/fichas/moto/piezas?motoId=${motoId}`, z.array(piezasDeFicha)).then(
      ([primera]) => vigente && setPiezas(primera ?? null),
      () => undefined,
    );
    return () => {
      vigente = false;
    };
  }, [api, motoId]);

  return piezas;
}
