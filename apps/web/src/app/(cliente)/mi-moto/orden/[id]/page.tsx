import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AvanceOrden } from '@/components/cliente/avance-orden';
import { RequiereCliente } from '@/components/cliente/requiere-cliente';

export const metadata: Metadata = { title: 'Avance de tu vehículo' };

export default function Avance() {
  return (
    <RequiereCliente>
      <Suspense>
        <AvanceOrden />
      </Suspense>
    </RequiereCliente>
  );
}
