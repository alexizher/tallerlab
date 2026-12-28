import type { Metadata } from 'next';
import { DetalleOrden } from '@/components/recepcion/detalle-orden';

export const metadata: Metadata = { title: 'Orden de trabajo' };

export default function Orden() {
  return <DetalleOrden />;
}
