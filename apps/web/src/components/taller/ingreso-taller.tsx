'use client';

import Image from 'next/image';
import { MarcoIngreso } from '@/components/marco-ingreso';
import { ConTallerLab } from '@/components/nombre-taller';
import { INGRESO_TALLER, nombreParaMostrar, useTaller } from '@/lib/taller';
import { FormularioEntrar } from './formulario-entrar';

/** Ingreso del personal con el logo, el color y los textos que configuró el taller. */
export function IngresoTaller() {
  const taller = useTaller();
  const nombre = nombreParaMostrar(taller);
  return (
    <MarcoIngreso
      logo={
        taller?.logoUrl ? (
          <Image
            src={taller.logoUrl}
            alt=""
            width={44}
            height={44}
            unoptimized
            className="size-11 object-contain p-1"
          />
        ) : (
          <span aria-hidden="true" className="font-heading text-2xl font-semibold text-grafito">
            {nombre.charAt(0).toUpperCase()}
          </span>
        )
      }
      nombre={nombre}
      titulo={taller?.ingresoTitulo ?? INGRESO_TALLER.titulo}
      texto={taller?.ingresoTexto ?? INGRESO_TALLER.texto}
      colorPropio={Boolean(taller?.colorPrimario)}
    >
      <div className="space-y-1">
        <h2 className="font-heading text-3xl leading-tight font-semibold">Iniciar sesión</h2>
        <p className="text-sm text-muted-foreground">Usa el correo que registró tu taller.</p>
      </div>
      <FormularioEntrar />
      <ConTallerLab />
    </MarcoIngreso>
  );
}
