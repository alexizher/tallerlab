import type { Metadata } from 'next';
import { PanelTiempos } from '@/components/taller/tiempos';

export const metadata: Metadata = { title: 'Tiempos' };

export default function TiemposPagina() {
  return <PanelTiempos />;
}
