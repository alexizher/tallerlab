'use client';

import { Atajos } from './atajos';
import { coincide, MAX_SUGERENCIAS } from './sugerencias';
import { usePiezasDeFicha } from './use-piezas-de-ficha';

/** Trabajos del plan de mantenimiento del modelo, para no escribir la mano de obra. */
export function SugerenciasTrabajo({
  motoId,
  texto,
  alElegir,
}: {
  readonly motoId: string;
  readonly texto: string;
  readonly alElegir: (trabajo: string) => void;
}) {
  const ficha = usePiezasDeFicha(motoId);
  const trabajos = (ficha?.trabajos ?? [])
    .filter((t) => coincide(t, texto))
    .slice(0, MAX_SUGERENCIAS);
  if (!ficha || trabajos.length === 0) return null;
  return (
    <Atajos
      titulo={`Del plan de mantenimiento de ${ficha.modelo}`}
      opciones={trabajos.map((nombre) => ({ nombre, alTocar: () => alElegir(nombre) }))}
    />
  );
}
