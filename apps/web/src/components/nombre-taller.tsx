'use client';

import { nombreParaMostrar, PLATAFORMA, useTaller } from '@/lib/taller';
import Image from 'next/image';

/** Nombre del taller; "TallerLab" mientras carga o si la API no contesta. */
export function NombreTaller() {
  const taller = useTaller();
  return (
    <span className="inline-flex items-center gap-2">
      {taller?.logoUrl && (
        <Image
          src={taller.logoUrl}
          alt=""
          width={32}
          height={32}
          unoptimized
          className="size-8 rounded object-contain"
        />
      )}
      {nombreParaMostrar(taller)}
    </span>
  );
}

/** Pie discreto: el taller va adelante y la plataforma queda al fondo. */
export function ConTallerLab() {
  return <p className="text-sm text-muted-foreground">con {PLATAFORMA}</p>;
}
