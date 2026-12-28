import type { Metadata } from 'next';
import { PanelConfiguracion } from '@/components/configuracion/panel';

export const metadata: Metadata = { title: 'Paquetes de servicio' };

export default function PanelPaquetes() {
  return <PanelConfiguracion seccion="paquetes" />;
}
