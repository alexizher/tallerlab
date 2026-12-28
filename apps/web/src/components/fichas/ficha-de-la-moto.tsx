'use client';

import { type FichaTecnica, fichaTecnica } from '@tallerlab/contracts';
import { BookOpen } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { useSesion } from '@/lib/sesion';
import { VistaFicha } from './ficha-tecnica';
import { mencionaKit } from './kit';
import { KitDeArrastre } from './kit-de-arrastre';

/** En la orden: la ficha del modelo de la moto, plegada para no tapar el trabajo. */
export function FichaDeLaMoto({
  motoId,
  textoOrden,
}: {
  readonly motoId: string;
  /** Falla, líneas y notas de la orden: si hablan del kit, el kit sale arriba sin abrir nada. */
  readonly textoOrden: string;
}) {
  const { api } = useSesion();
  const [fichas, setFichas] = useState<readonly FichaTecnica[] | null>(null);

  useEffect(() => {
    api(`/catalogos/fichas/moto?motoId=${motoId}`, z.array(fichaTecnica)).then(setFichas, () =>
      setFichas([]),
    );
  }, [api, motoId]);

  if (!fichas) return null;
  const [ficha] = fichas;
  if (!ficha) {
    return (
      <p className="text-sm text-muted-foreground">
        No hay ficha técnica de este modelo.{' '}
        <Link href="/taller/fichas" className="underline">
          Buscar otra
        </Link>
      </p>
    );
  }
  return (
    <>
      {mencionaKit(textoOrden) && <KitDeArrastre ficha={ficha} />}
      <details className="rounded-xl border border-border p-4">
        <summary className="flex cursor-pointer items-center gap-2 font-heading text-xl font-semibold">
          <BookOpen aria-hidden className="size-5" />
          Ficha técnica: {ficha.marca} {ficha.modelo}
        </summary>
        <div className="mt-3">
          <VistaFicha ficha={ficha} />
        </div>
      </details>
    </>
  );
}
