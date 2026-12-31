import type { Metadata } from 'next';
import { Suspense } from 'react';
import { BuscarFichas } from '@/components/fichas/buscar-fichas';

export const metadata: Metadata = { title: 'Fichas técnicas' };

export default function FichasPagina() {
  return (
    <Suspense>
      <BuscarFichas />
    </Suspense>
  );
}
