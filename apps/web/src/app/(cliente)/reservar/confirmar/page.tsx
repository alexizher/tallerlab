import type { Metadata } from 'next';
import { ConfirmarInvitado } from '@/components/cliente/confirmar-invitado';

export const metadata: Metadata = {
  title: 'Confirmar cita',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function ConfirmarCita() {
  return (
    <section className="mx-auto flex max-w-lg flex-col gap-6 py-6">
      <h1 className="font-heading text-3xl font-bold">Confirmar cita</h1>
      <ConfirmarInvitado />
    </section>
  );
}
