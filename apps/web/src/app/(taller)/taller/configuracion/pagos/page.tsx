import type { Metadata } from 'next';
import { PanelConfiguracion } from '@/components/configuracion/panel';

export const metadata: Metadata = { title: 'Datos de pago' };

export default function PanelPagos() {
  return <PanelConfiguracion seccion="pagos" />;
}
