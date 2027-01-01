'use client';

import { buttonVariants } from '@/components/ui/button';
import { CORREO_TALLERLAB, URL_TALLERLAB } from '@/lib/sitio-publico';
import { avisoDeTaller, type ProblemaTaller } from '@/lib/taller';

/** En vez de formularios que no llevan a nada: qué pasó con esta dirección y qué hacer. */
export function TallerNoDisponible({ problema }: { readonly problema: ProblemaTaller }) {
  // Solo se muestra después de consultar la API, así que siempre corre en el navegador.
  const { titulo, texto } = avisoDeTaller(problema, window.location.hostname);
  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-4 px-5 py-12">
      <h1 className="font-heading text-4xl leading-tight font-semibold text-balance">{titulo}</h1>
      <p className="text-lg text-pretty">{texto}</p>
      <a
        href={URL_TALLERLAB}
        className={buttonVariants({ size: 'lg', className: 'min-h-12 self-start px-5 text-base' })}
      >
        Ir a TallerLab
      </a>
      <p className="text-muted-foreground">
        Si es tu taller, escríbenos a{' '}
        <a
          href={`mailto:${CORREO_TALLERLAB}`}
          className="text-primary underline underline-offset-4"
        >
          {CORREO_TALLERLAB}
        </a>
        .
      </p>
    </main>
  );
}
