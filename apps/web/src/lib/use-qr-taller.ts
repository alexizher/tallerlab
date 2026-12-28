'use client';

import { useArchivo } from './use-archivo';

/** QR del taller; `version` cambia la ruta para forzar la recarga tras subir uno nuevo. */
export function useQrTaller(tieneQr: boolean, version: number): string | null {
  return useArchivo(tieneQr ? `/configuracion/qr?v=${version}` : null);
}
