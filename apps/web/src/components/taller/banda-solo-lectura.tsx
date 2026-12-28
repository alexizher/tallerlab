'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';
import { estaEnSoloLectura, suscribirSoloLectura } from '@/lib/solo-lectura';

/** Aviso fijo cuando el taller no tiene prueba ni periodo pagado: solo puede consultar. */
export function BandaSoloLectura() {
  const activa = useSyncExternalStore(suscribirSoloLectura, estaEnSoloLectura, () => false);
  if (!activa) return null;
  return (
    <div
      role="alert"
      className="sticky top-0 z-40 flex flex-wrap items-center justify-between gap-2 bg-destructive px-4 py-2 text-sm text-white"
    >
      <span>
        Tu suscripción venció: puedes consultar y entregar los vehículos que ya están en el taller,
        pero no registrar nada nuevo.
      </span>
      <Link
        href="/taller/suscripcion"
        className="rounded-lg bg-white px-3 py-1 font-medium text-destructive"
      >
        Pagar
      </Link>
    </div>
  );
}
