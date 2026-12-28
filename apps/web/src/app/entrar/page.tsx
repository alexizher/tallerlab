import type { Metadata } from 'next';
import { ConTallerLab, NombreTaller } from '@/components/nombre-taller';
import { FormularioEntrar } from '@/components/taller/formulario-entrar';

export const metadata: Metadata = { title: 'Entrar al taller' };

export default function Entrar() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <div>
        <p className="font-heading text-xl font-semibold text-muted-foreground">
          <NombreTaller />
        </p>
        <h1 className="mt-2 font-heading text-4xl font-bold">Entrar al taller</h1>
        <p className="mt-2 text-muted-foreground">
          Para el personal: administración, recepción y mecánicos.
        </p>
      </div>
      <FormularioEntrar />
      <ConTallerLab />
    </main>
  );
}
