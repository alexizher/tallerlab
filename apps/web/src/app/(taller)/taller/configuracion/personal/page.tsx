import type { Metadata } from 'next';
import { PanelConfiguracion } from '@/components/configuracion/panel';

export const metadata: Metadata = { title: 'Personal' };

export default function PanelPersonal() {
  return <PanelConfiguracion seccion="personal" />;
}
