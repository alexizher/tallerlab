import type { Metadata } from 'next';
import { PanelComisiones } from '@/components/taller/comisiones';

export const metadata: Metadata = { title: 'Comisiones' };

export default function ComisionesPagina() {
  return <PanelComisiones />;
}
