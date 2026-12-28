import type { Metadata } from 'next';
import { PanelConfiguracion } from '@/components/configuracion/panel';

export const metadata: Metadata = { title: 'Ubicación' };

export default function PanelUbicacion() {
  return <PanelConfiguracion seccion="ubicacion" />;
}
