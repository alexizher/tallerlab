import type { Metadata } from 'next';
import { PanelInventario } from '@/components/taller/inventario';

export const metadata: Metadata = { title: 'Inventario' };

export default function InventarioPagina() {
  return <PanelInventario />;
}
