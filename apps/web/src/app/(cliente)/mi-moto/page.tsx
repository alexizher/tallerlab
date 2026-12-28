import type { Metadata } from 'next';
import { MisMotos } from '@/components/cliente/mis-motos';
import { RequiereCliente } from '@/components/cliente/requiere-cliente';

export const metadata: Metadata = { title: 'Mi vehículo' };

export default function MiMoto() {
  return (
    <RequiereCliente>
      <MisMotos />
    </RequiereCliente>
  );
}
