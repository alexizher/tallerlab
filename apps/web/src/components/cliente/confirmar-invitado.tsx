'use client';

import { reservaInvitadoCreada, type ReservaInvitadoCreada } from '@tallerlab/contracts';
import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { peticion } from '@/lib/api';
import { olvidarPendiente } from '@/lib/reserva-pendiente';
import { useTaller } from '@/lib/taller';
import { ReservaInvitadaLista } from './reserva-invitada-lista';

/**
 * Destino del enlace del correo. El token va en el fragmento (`#`), que el navegador no manda
 * al servidor. La cita se confirma al centella el botón, no al abrir la página: un programa que
 * revise el enlace antes de que llegue a la persona no la consume.
 */
export function ConfirmarInvitado() {
  const taller = useTaller();
  // Sin servidor no hay fragmento: el primer pintado coincide y luego lee la barra de direcciones.
  const fragmento = useSyncExternalStore(
    () => () => undefined,
    () => window.location.hash.slice(1),
    () => null,
  );
  const token = fragmento || null;
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [reserva, setReserva] = useState<ReservaInvitadoCreada | null>(null);

  async function confirmar() {
    if (!token) return;
    setEnviando(true);
    try {
      const creada = await peticion('/reservas/invitado/confirmar', reservaInvitadoCreada, {
        metodo: 'POST',
        cuerpo: { token },
      });
      olvidarPendiente();
      // El enlace ya se usó: se quita de la barra para que no quede a la vista.
      window.history.replaceState(null, '', window.location.pathname);
      setReserva(creada);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo confirmar la cita');
    } finally {
      setEnviando(false);
    }
  }

  if (reserva) return <ReservaInvitadaLista reserva={reserva} />;
  if (fragmento === null) return <p className="text-muted-foreground">Cargando…</p>;
  if (token === null) {
    return (
      <p role="alert">
        Este enlace está incompleto. Ábrelo desde el correo o{' '}
        <Link href="/reservar" className="text-primary underline">
          pide la reserva de nuevo
        </Link>
        .
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-4 rounded-xl bg-card p-5 text-card-foreground">
      <h2 className="font-heading text-xl font-semibold">Confirma tu cita</h2>
      <p>Al confirmar se reserva la hora y se crea tu ficha en {taller?.nombre ?? 'el taller'}.</p>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}{' '}
          <Link href="/reservar" className="underline">
            Reservar de nuevo
          </Link>
        </p>
      )}
      <Button size="lg" disabled={enviando || error !== null} onClick={() => void confirmar()}>
        Confirmar mi cita
      </Button>
    </div>
  );
}
