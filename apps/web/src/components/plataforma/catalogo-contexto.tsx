'use client';

import type { CatalogoPanel, PlanTaller } from '@tallerlab/contracts';
import { createContext, type ReactNode, useContext, useMemo } from 'react';

type Nombres = Readonly<Record<PlanTaller, string>>;

/** Mientras carga el catálogo se muestran los nombres de fábrica. */
const INICIALES: Nombres = { BASICO: 'Básico', TALLER: 'Taller', PRO: 'Pro' };
const Contexto = createContext<Nombres>(INICIALES);

export function ProveedorNombresPlan({
  catalogo,
  children,
}: {
  readonly catalogo: CatalogoPanel | null;
  readonly children: ReactNode;
}) {
  const nombres = useMemo<Nombres>(
    () => ({
      ...INICIALES,
      ...Object.fromEntries((catalogo?.planes ?? []).map(({ plan, nombre }) => [plan, nombre])),
    }),
    [catalogo],
  );
  return <Contexto.Provider value={nombres}>{children}</Contexto.Provider>;
}

export const useNombresPlan = (): Nombres => useContext(Contexto);
