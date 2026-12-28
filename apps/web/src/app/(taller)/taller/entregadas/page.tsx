import type { Metadata } from 'next';
import { HistorialEntregadas } from '@/components/taller/entregadas';

export const metadata: Metadata = { title: 'Entregadas' };

export default function EntregadasPagina() {
  return <HistorialEntregadas />;
}
