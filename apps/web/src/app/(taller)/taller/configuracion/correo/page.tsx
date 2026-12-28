import type { Metadata } from 'next';
import { PanelConfiguracion } from '@/components/configuracion/panel';

export const metadata: Metadata = { title: 'Plantillas de correo' };

export default function PanelCorreo() {
  return <PanelConfiguracion seccion="correo" />;
}
