'use client';

import type { ReservaInvitadoCreada } from '@tallerlab/contracts';
import Link from 'next/link';
import { fechaDe, formatoDia, formatoHora } from '@/lib/fechas';
import { useTaller } from '@/lib/taller';

/** Tras confirmar con el enlace del correo: el enlace de seguimiento y la invitación a crear cuenta. */
export function ReservaInvitadaLista({ reserva }: { readonly reserva: ReservaInvitadoCreada }) {
  const taller = useTaller();
  const enlace = `${window.location.origin}/m/${reserva.token}`;
  return (
    <div className="flex flex-col gap-4 rounded-xl bg-card p-5 text-card-foreground">
      <h2 className="font-heading text-xl font-semibold">Reserva confirmada</h2>
      <p>
        Te esperamos el{' '}
        <span className="first-letter:lowercase">{formatoDia(fechaDe(reserva.inicio))}</span> a las{' '}
        {formatoHora(reserva.inicio)}
        {taller && ` en ${taller.nombre}`}.
      </p>
      <div className="flex flex-col gap-1 rounded-lg bg-muted p-3 text-sm">
        <p className="font-medium">Tu enlace para seguir el estado de tu vehículo</p>
        <a href={enlace} className="break-all text-primary underline">
          {enlace}
        </a>
        <p className="text-muted-foreground">
          También te lo enviamos al correo. Guárdalo: quien lo tenga puede ver el avance de tu
          vehículo, así que no lo compartas.
        </p>
      </div>
      <section aria-labelledby="cuenta-invitado" className="flex flex-col gap-2 border-t pt-4">
        <h3 id="cuenta-invitado" className="font-medium">
          ¿Quieres una cuenta? Es opcional
        </h3>
        <p className="text-sm text-muted-foreground">
          Con una cuenta ves en un solo lugar el historial de tus vehículos y tus reservas, y
          recibes avisos de mantenimiento. Entra con el mismo correo con el que reservaste y esta
          cita quedará en tu perfil, sin repetir datos.
        </p>
        <Link href="/ingresar" className="text-primary underline">
          Entrar con mi correo
        </Link>
      </section>
    </div>
  );
}
