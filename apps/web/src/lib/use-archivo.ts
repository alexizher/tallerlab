'use client';

import { useEffect, useState } from 'react';
import { useSesion } from './sesion';

/** Descarga una imagen protegida con la sesión y la expone como URL local. */
export function useArchivo(ruta: string | null): string | null {
  const { archivo } = useSesion();
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!ruta) return;
    let actual: string | null = null;
    let vigente = true;
    archivo(ruta).then(
      (blob) => {
        if (!vigente) return;
        actual = URL.createObjectURL(blob);
        setUrl(actual);
      },
      () => vigente && setUrl(null),
    );
    return () => {
      vigente = false;
      if (actual) URL.revokeObjectURL(actual);
    };
  }, [ruta, archivo]);

  return ruta ? url : null;
}
