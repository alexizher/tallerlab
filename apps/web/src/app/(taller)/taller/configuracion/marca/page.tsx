import type { Metadata } from 'next';
import { PanelConfiguracion } from '@/components/configuracion/panel';

export const metadata: Metadata = { title: 'Logo y colores' };

export default function PanelMarca() {
  return <PanelConfiguracion seccion="marca" />;
}
