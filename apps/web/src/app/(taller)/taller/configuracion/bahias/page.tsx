import type { Metadata } from 'next';
import { PanelConfiguracion } from '@/components/configuracion/panel';

export const metadata: Metadata = { title: 'Bahías' };

export default function PanelBahias() {
  return <PanelConfiguracion seccion="bahias" />;
}
