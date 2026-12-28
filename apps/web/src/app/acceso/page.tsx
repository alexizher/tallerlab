import type { Metadata } from 'next';
import { AccesoCorreo } from '@/components/cliente/acceso-correo';

export const metadata: Metadata = {
  title: 'Entrar desde el correo',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function Acceso() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="font-heading text-3xl font-bold">Entrar a tu cuenta</h1>
      <AccesoCorreo />
    </main>
  );
}
