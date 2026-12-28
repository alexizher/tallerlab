import type { Metadata } from 'next';
import { PanelIngresos } from '@/components/taller/ingresos';

export const metadata: Metadata = { title: 'Ingresos' };

export default function IngresosPagina() {
  return <PanelIngresos />;
}
