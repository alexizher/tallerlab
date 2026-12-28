'use client';

import { reciboOrden } from '@tallerlab/contracts';
import { useCallback } from 'react';
import { ReciboDeOrden } from '@/components/recibo/recibo-de-orden';
import { peticion } from '@/lib/api';

/** Recibo de una visita anterior, con el enlace de la moto y sin cuenta. */
export function ReciboEnlace({
  token,
  numero,
}: {
  readonly token: string;
  readonly numero: number;
}) {
  const cargar = useCallback(
    () =>
      peticion(`/publico/motos/${encodeURIComponent(token)}/ordenes/${numero}/recibo`, reciboOrden),
    [token, numero],
  );
  return <ReciboDeOrden cargar={cargar} />;
}
