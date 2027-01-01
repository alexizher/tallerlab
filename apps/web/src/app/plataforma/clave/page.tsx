import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { FormularioClave } from '@/components/taller/formulario-clave';
import { esDominioRaiz } from '@/lib/proxy-api';

export const metadata: Metadata = {
  title: 'Contraseña del panel',
  robots: { index: false, follow: false },
};

const PANEL = {
  ruta: '/plataforma/admin/clave',
  entrada: '/plataforma/admin',
  textoEntrar: 'Entrar al panel',
  ayuda: 'pide uno nuevo a quien administra el panel.',
};

export default function ClavePlataforma() {
  return (
    <Suspense fallback={<p className="p-6">Cargando…</p>}>
      <ClaveEnDominioRaiz />
    </Suspense>
  );
}

async function ClaveEnDominioRaiz() {
  if (!esDominioRaiz((await headers()).get('host'), process.env.DOMINIO_BASE)) notFound();
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <div>
        <p className="font-heading text-xl font-semibold text-muted-foreground">TallerLab</p>
        <h1 className="mt-2 font-heading text-4xl font-semibold">Pon tu contraseña</h1>
        <p className="mt-2 text-muted-foreground">Con ella entras al panel de administración.</p>
      </div>
      <FormularioClave destino={PANEL} />
    </main>
  );
}
