import type { Metadata } from 'next';
import { PanelCompras } from '@/components/compras/panel-compras';

export const metadata: Metadata = { title: 'Compras' };

export default function ComprasPagina() {
  return <PanelCompras />;
}
