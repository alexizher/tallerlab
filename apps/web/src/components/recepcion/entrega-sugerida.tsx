'use client';

import { type EntregaSugerida, entregaSugerida } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { formatoDia } from '@/lib/fechas';
import { useSesion } from '@/lib/sesion';

/** Fecha que mostrador le puede ofrecer al cliente. Sin datos suficientes no muestra nada. */
export function FechaSugerida({
  ordenId,
  version,
}: {
  readonly ordenId: string;
  /** Cambia con cada etapa: la fecha se calcula de nuevo. */
  readonly version: number;
}) {
  const { api } = useSesion();
  const [sugerida, setSugerida] = useState<EntregaSugerida | null>(null);

  useEffect(() => {
    let vigente = true;
    // Es una ayuda: si falla, la orden se atiende igual.
    api(`/tiempos/ordenes/${ordenId}/entrega`, entregaSugerida).then(
      (s) => vigente && setSugerida(s),
      () => vigente && setSugerida(null),
    );
    return () => {
      vigente = false;
    };
  }, [api, ordenId, version]);

  if (!sugerida?.fecha) return null;
  return (
    <p className="text-sm">
      Entrega sugerida: <span className="font-medium">{formatoDia(sugerida.fecha)}</span>
      <span className="block text-muted-foreground">
        Según lo que tardaron {sugerida.ordenes} órdenes desde esta etapa. El cliente no la ve.
      </span>
    </p>
  );
}
