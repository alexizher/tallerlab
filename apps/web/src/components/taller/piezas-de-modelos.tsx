'use client';

import { type PiezaDeModelos, piezaDeModelos } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Atajos } from '@/components/propuestas/atajos';
import { coincide, MAX_SUGERENCIAS } from '@/components/propuestas/sugerencias';
import { useSesion } from '@/lib/sesion';

/** Lo que usan los modelos que atiende el taller y todavía no tiene en inventario. */
export function PiezasDeModelos({
  texto,
  version,
  alElegir,
}: {
  readonly texto: string;
  /** Cambia al crear un repuesto, para no volver a proponerlo. */
  readonly version: number;
  readonly alElegir: (pieza: PiezaDeModelos) => void;
}) {
  const { api } = useSesion();
  const [piezas, setPiezas] = useState<readonly PiezaDeModelos[]>([]);

  useEffect(() => {
    let vigente = true;
    api('/catalogos/fichas/taller/piezas', z.array(piezaDeModelos)).then(
      (recibidas) => vigente && setPiezas(recibidas),
      () => undefined,
    );
    return () => {
      vigente = false;
    };
  }, [api, version]);

  const parecidas = piezas
    .filter((p) => p.nombre !== texto && coincide(p.nombre, texto))
    .slice(0, MAX_SUGERENCIAS);
  if (parecidas.length === 0 || piezas.some((p) => p.nombre === texto)) return null;
  return (
    <Atajos
      titulo="Lo que usan los vehículos que atiendes"
      opciones={parecidas.map((p) => ({ nombre: p.nombre, alTocar: () => alElegir(p) }))}
    />
  );
}
