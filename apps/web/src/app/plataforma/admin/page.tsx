import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { PanelPlataforma } from '@/components/plataforma/panel-plataforma';
import { esDominioRaiz } from '@/lib/proxy-api';

export const metadata: Metadata = {
  title: 'Administración de plataforma',
  robots: { index: false, follow: false },
};

export default function AdministracionPlataforma() {
  return (
    <Suspense fallback={<p className="p-6">Cargando…</p>}>
      <PanelEnDominioRaiz />
    </Suspense>
  );
}

async function PanelEnDominioRaiz() {
  if (!esDominioRaiz((await headers()).get('host'), process.env.DOMINIO_BASE)) notFound();
  return <PanelPlataforma />;
}
