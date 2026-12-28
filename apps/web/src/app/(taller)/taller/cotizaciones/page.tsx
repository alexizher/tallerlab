import type { Metadata } from 'next';
import { PanelCotizaciones } from '@/components/taller/cotizaciones';

export const metadata: Metadata = { title: 'Cotizaciones' };
export default function Cotizaciones() {
  return <PanelCotizaciones />;
}
