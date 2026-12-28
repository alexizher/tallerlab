import type { Metadata } from 'next';
import { IngresoCodigo } from '@/components/cliente/ingreso-codigo';
import { ConTallerLab } from '@/components/nombre-taller';

export const metadata: Metadata = { title: 'Entrar' };

export default function Ingresar() {
  return (
    <section className="flex flex-col gap-6 py-6">
      <h1 className="font-heading text-4xl font-bold">Entra para ver tu vehículo</h1>
      <IngresoCodigo />
      <ConTallerLab />
    </section>
  );
}
