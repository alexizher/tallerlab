import type { Metadata } from 'next';
import { PanelConfiguracion } from '@/components/configuracion/panel';

export const metadata: Metadata = { title: 'Horario' };

export default function PanelHorario() {
  return <PanelConfiguracion seccion="horario" />;
}
