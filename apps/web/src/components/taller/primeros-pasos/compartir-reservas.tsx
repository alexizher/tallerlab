'use client';

import { useState } from 'react';
import { nombreParaMostrar, useTaller } from '@/lib/taller';

/** Abre el menú de compartir del celular; en el computador copia el enlace. */
export function CompartirReservas() {
  const taller = nombreParaMostrar(useTaller());
  const [aviso, setAviso] = useState<string | null>(null);

  async function compartir() {
    const url = `${window.location.origin}/reservar`;
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ title: `Reserva tu turno en ${taller}`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setAviso('Enlace copiado. Pégalo en tu estado de WhatsApp o en tus redes.');
    } catch (e) {
      // Cerrar el menú de compartir sin escoger no es un error.
      if (e instanceof DOMException && e.name === 'AbortError') return;
      setAviso(`Tu enlace es ${url}`);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => void compartir()}
        className="min-h-15 w-full rounded-2xl bg-primary px-4 text-lg font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        Compartir mi enlace de reservas
      </button>
      {aviso && (
        <p role="status" className="break-words">
          {aviso}
        </p>
      )}
    </div>
  );
}
