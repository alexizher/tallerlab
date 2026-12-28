import type { Metadata } from 'next';
import { ConTallerLab, NombreTaller } from '@/components/nombre-taller';
import { FormularioClave } from '@/components/taller/formulario-clave';

export const metadata: Metadata = { title: 'Poner contraseña', robots: { index: false } };

export default function DefinirClave() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 px-6 py-16">
      <div>
        <p className="font-heading text-xl font-semibold text-muted-foreground">
          <NombreTaller />
        </p>
        <h1 className="mt-2 font-heading text-4xl font-bold">Pon tu contraseña</h1>
        <p className="mt-2 text-muted-foreground">
          Con ella entras al taller desde la tablet o el computador.
        </p>
      </div>
      <FormularioClave />
      <ConTallerLab />
    </main>
  );
}
