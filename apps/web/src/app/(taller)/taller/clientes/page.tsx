import type { Metadata } from 'next';
import { PanelClientes } from '@/components/taller/clientes';

export const metadata: Metadata = { title: 'Clientes' };

export default function ClientesPagina() {
  return <PanelClientes />;
}
