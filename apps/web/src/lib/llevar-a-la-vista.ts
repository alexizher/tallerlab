'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** Baja la pantalla hasta `ref` después de pintar, solo si su comienzo no se ve. */
export function useLlevarALaVista<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [pedido, setPedido] = useState(0);
  useEffect(() => {
    const destino = ref.current;
    if (!pedido || !destino) return;
    const { top } = destino.getBoundingClientRect();
    if (top < 0 || top > window.innerHeight / 2) destino.scrollIntoView({ block: 'start' });
  }, [pedido]);
  const llevar = useCallback(() => setPedido((n) => n + 1), []);
  return [ref, llevar] as const;
}
