import type { Metadata } from 'next';
import { Tablero } from '@/components/taller/tablero';

export const metadata: Metadata = { title: 'Órdenes' };

export default function Ordenes() {
  return <Tablero />;
}
