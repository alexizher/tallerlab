import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NombreTaller, ConTallerLab } from '@/components/nombre-taller';
import { VistaMoto } from '@/components/enlace/vista-moto';

export const metadata: Metadata = {
  title: 'Tu vehículo',
  robots: { index: false, follow: false },
  referrer: 'no-referrer',
};

export default function EnlaceMoto() {
  return (
    <div className="flex min-h-full flex-1 flex-col">
      <header className="flex h-14 items-center bg-card px-4 shadow-[0_1px_0_var(--border)]">
        <span className="font-heading text-xl font-bold">
          <NombreTaller />
        </span>
      </header>
      <main className="mx-auto w-full max-w-lg flex-1 px-4 py-6">
        <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
          <VistaMoto />
        </Suspense>
        <div className="mt-10">
          <ConTallerLab />
        </div>
      </main>
    </div>
  );
}
