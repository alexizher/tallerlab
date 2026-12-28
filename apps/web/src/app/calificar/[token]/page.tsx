import type { Metadata } from 'next';
import { Suspense } from 'react';
import { EncuestaPorEnlace } from '@/components/enlace/encuesta-por-enlace';
import { NombreTaller } from '@/components/nombre-taller';

export const metadata: Metadata = {
  title: 'Califica el servicio',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function CalificarPublica() {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 px-4 py-8">
      <header className="font-heading text-xl font-semibold">
        <NombreTaller />
      </header>
      <Suspense fallback={<p>Cargando…</p>}>
        <EncuestaPorEnlace />
      </Suspense>
    </main>
  );
}
