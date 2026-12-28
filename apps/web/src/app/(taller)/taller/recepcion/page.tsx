import type { Metadata } from 'next';
import { InicioRecepcion } from '@/components/recepcion/inicio-recepcion';

export const metadata: Metadata = { title: 'Recepción' };

export default function Recepcion() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-heading text-3xl font-bold">Recibir un vehículo</h1>
      <InicioRecepcion />
    </div>
  );
}
