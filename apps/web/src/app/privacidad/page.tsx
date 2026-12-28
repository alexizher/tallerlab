import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Suspense } from 'react';
import { PoliticaDatos } from '@/components/politica-datos';
import { esDominioRaiz } from '@/lib/proxy-api';
import { CORREO_TALLERLAB } from '@/lib/sitio-publico';

export const metadata: Metadata = { title: 'Tratamiento de datos' };

async function AvisoDePrivacidad() {
  if (!esDominioRaiz((await headers()).get('host'), process.env.DOMINIO_BASE)) {
    return <PoliticaDatos />;
  }

  return (
    <div className="space-y-4">
      <p>
        Al registrar tu taller, TallerLab solicita sus datos y los de la persona que va a
        administrarlo. Los usa para crear el espacio del taller y confirmar el correo de la cuenta.
        También anota qué páginas y acciones usa cada cuenta, sin su contenido, para encontrar y
        corregir fallas.
      </p>
      <p>
        Para consultar, corregir o solicitar el borrado de tus datos de registro, escribe a{' '}
        <a className="text-primary underline" href={`mailto:${CORREO_TALLERLAB}`}>
          {CORREO_TALLERLAB}
        </a>
        .
      </p>
    </div>
  );
}

export default function Privacidad() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12">
      <h1 className="font-heading text-4xl font-bold">Política de tratamiento de datos</h1>
      <p className="mt-3 text-muted-foreground">
        Según la Ley 1581 de 2012 y el Decreto 1377 de 2013.
      </p>
      <div className="mt-8">
        <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
          <AvisoDePrivacidad />
        </Suspense>
      </div>
    </main>
  );
}
