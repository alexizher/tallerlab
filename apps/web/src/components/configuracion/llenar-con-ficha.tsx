'use client';

import {
  atiende,
  type FichaResumen,
  fichaResumen,
  piezasDeFicha,
  type RevisionDeFicha,
} from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Atajos } from '@/components/propuestas/atajos';
import { Label } from '@/components/ui/label';
import { useSesion } from '@/lib/sesion';
import { useTaller } from '@/lib/taller';

/** Escoge un modelo y una de sus revisiones para no escribir la lista de trabajos. */
export function LlenarConFicha({
  id,
  alElegir,
}: {
  readonly id: string;
  readonly alElegir: (revision: RevisionDeFicha, modelo: string) => void;
}) {
  const { api } = useSesion();
  const vehiculos = useTaller()?.vehiculos ?? 'AMBOS';
  const [todas, setTodas] = useState<readonly FichaResumen[]>([]);
  const [elegida, setElegida] = useState('');
  const [plan, setPlan] = useState<readonly RevisionDeFicha[]>([]);
  const [error, setError] = useState(false);

  useEffect(() => {
    api('/catalogos/fichas', z.array(fichaResumen)).then(setTodas, () => undefined);
  }, [api]);

  useEffect(() => {
    if (!elegida) return;
    let vigente = true;
    api(`/catalogos/fichas/${elegida}/piezas`, piezasDeFicha).then(
      (ficha) => vigente && setPlan(ficha.plan),
      () => vigente && setError(true),
    );
    return () => {
      vigente = false;
    };
  }, [api, elegida]);

  const fichas = todas.filter((f) => f.conPlan && atiende(vehiculos, f.tipo));
  const ficha = fichas.find((f) => f.id === elegida);
  if (fichas.length === 0) return null;
  return (
    <div className="flex flex-col gap-3 sm:col-span-2">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={id}>Llenar con el manual de un modelo (opcional)</Label>
        <select
          id={id}
          value={elegida}
          onChange={(e) => {
            setElegida(e.target.value);
            setPlan([]);
            setError(false);
          }}
          className="h-11 rounded-md border bg-background px-3 text-sm"
        >
          <option value="">Escoge el modelo</option>
          {fichas.map((f) => (
            <option key={f.id} value={f.id}>
              {f.marca} {f.modelo}
            </option>
          ))}
        </select>
      </div>
      {ficha && plan.length > 0 && (
        <Atajos
          titulo={`Revisiones de ${ficha.marca} ${ficha.modelo}`}
          opciones={plan.map((r) => ({
            nombre: `${r.km.toLocaleString('es-CO')} km`,
            alTocar: () => alElegir(r, `${ficha.marca} ${ficha.modelo}`),
          }))}
        />
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          No se pudo cargar el plan. Puedes escribir la lista.
        </p>
      )}
    </div>
  );
}
