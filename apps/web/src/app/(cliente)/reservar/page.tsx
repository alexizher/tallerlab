import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SelectorCupos } from '@/components/cliente/selector-cupos';

export const metadata: Metadata = { title: 'Reservar turno' };

export default function Reservar() {
  return (
    <Suspense>
      <SelectorCupos />
    </Suspense>
  );
}
