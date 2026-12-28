'use client';

import { useSyncExternalStore } from 'react';
import { hayPeticionesLentas, suscribirEspera } from '@/lib/espera-api';

/** El servidor gratis se apaga si nadie lo usa; al volver tarda en contestar. */
export function AvisoIniciando() {
  const lenta = useSyncExternalStore(suscribirEspera, hayPeticionesLentas, () => false);
  if (!lenta) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-4 z-50 mx-auto flex w-fit max-w-[90vw] items-center gap-3 rounded-lg bg-foreground px-4 py-3 text-sm text-background shadow-lg"
    >
      <span
        aria-hidden
        className="size-4 shrink-0 animate-spin rounded-full border-2 border-background border-t-transparent"
      />
      Iniciando TallerLab. Si no la has abierto en un rato, puede tardar hasta un minuto.
    </div>
  );
}
