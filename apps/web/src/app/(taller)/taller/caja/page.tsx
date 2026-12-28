import type { Metadata } from 'next';
import { PanelCajaDiaria } from '@/components/taller/caja-diaria';

export const metadata: Metadata = { title: 'Caja diaria' };

export default function CajaPagina() {
  return <PanelCajaDiaria />;
}
