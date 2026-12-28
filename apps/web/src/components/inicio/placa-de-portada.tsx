'use client';

import { Placa } from '@/components/placa';
import { useTaller } from '@/lib/taller';

/** Una placa de ejemplo, de carro si el taller solo recibe carros. */
export function PlacaDePortada() {
  const placa = useTaller()?.vehiculos === 'CARROS' ? 'ABC123' : 'ABC12D';
  return (
    <Placa
      placa={placa}
      ciudad="MEDELLÍN"
      size="lg"
      className="-rotate-3 self-center shadow-xl md:self-auto"
    />
  );
}
