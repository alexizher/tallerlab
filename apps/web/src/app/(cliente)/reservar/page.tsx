import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Reservar } from '@/components/cliente/reservar';

export const metadata: Metadata = { title: 'Reservar turno' };

export default function PaginaReservar() {
  return (
    <Suspense>
      <Reservar />
    </Suspense>
  );
}
