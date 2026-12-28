import type { Metadata } from 'next';
import { MiPerfil } from '@/components/cliente/mi-perfil';
import { RequiereCliente } from '@/components/cliente/requiere-cliente';

export const metadata: Metadata = { title: 'Mi perfil' };

export default function Perfil() {
  return (
    <RequiereCliente>
      <MiPerfil />
    </RequiereCliente>
  );
}
