import type { Metadata } from 'next';
import { PanelConfiguracion } from '@/components/configuracion/panel';

export const metadata: Metadata = { title: 'Vehículos' };

export default function PanelVehiculos() {
  return <PanelConfiguracion seccion="vehiculos" />;
}
