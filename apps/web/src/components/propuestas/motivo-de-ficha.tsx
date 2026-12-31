'use client';

import { Atajos } from './atajos';
import { motivoDeCambio } from './plan-de-ficha';
import { useCambiosAnotados } from './use-cambios-anotados';
import { usePiezasDeFicha } from './use-piezas-de-ficha';

/** Propone el texto que lee el cliente cuando a la pieza ya le toca cambio. */
export function MotivoDeFicha({
  motoId,
  km,
  descripcion,
  motivo,
  alElegir,
}: {
  readonly motoId: string;
  readonly km: number;
  readonly descripcion: string;
  readonly motivo: string;
  readonly alElegir: (motivo: string) => void;
}) {
  const ficha = usePiezasDeFicha(motoId);
  const anotados = useCambiosAnotados(motoId);
  // Sin saber qué tiene puesto no se le dice nada al cliente.
  const texto = anotados && motivoDeCambio(ficha, anotados, descripcion, km);
  if (!texto || motivo.trim()) return null;
  return (
    <Atajos
      titulo="Puedes decirle al cliente"
      opciones={[{ nombre: texto, alTocar: () => alElegir(texto) }]}
    />
  );
}
