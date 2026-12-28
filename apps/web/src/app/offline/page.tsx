import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Sin conexión' };

export default function SinConexion() {
  return (
    <main className="mx-auto flex max-w-md flex-1 flex-col justify-center gap-3 px-6">
      <h1 className="font-heading text-3xl font-bold">No hay conexión a internet</h1>
      <p className="text-muted-foreground">
        Revisa los datos o el wifi. La página se recarga sola cuando vuelva la señal.
      </p>
    </main>
  );
}
