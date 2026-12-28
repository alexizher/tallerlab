import type { Metadata } from 'next';
import { PanelSuscripcion } from '@/components/taller/suscripcion/panel';

export const metadata: Metadata = { title: 'Suscripción' };

export default function Suscripcion() {
  return <PanelSuscripcion />;
}
