'use client';

import { useArchivo } from '@/lib/use-archivo';

/** Miniatura de una foto que exige sesión. Al tocarla se abre completa. */
export function FotoProtegida({ ruta, alt }: { ruta: string; alt: string }) {
  const url = useArchivo(ruta);
  if (!url) return <span className="aspect-square rounded-md bg-muted" />;
  return (
    <a href={url} target="_blank" rel="noreferrer" className="block">
      {/* eslint-disable-next-line @next/next/no-img-element -- imagen protegida (blob local) */}
      <img src={url} alt={alt} className="aspect-square w-full rounded-md object-cover" />
    </a>
  );
}
