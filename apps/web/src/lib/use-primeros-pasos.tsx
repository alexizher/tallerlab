'use client';

import { type PasoTaller, type PrimerosPasos, primerosPasos } from '@tallerlab/contracts';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { pasosPendientes } from './primeros-pasos';
import { useSesion } from './sesion';

interface ContextoPasos {
  /** Null mientras carga, si no es de la administración o si no se pudo consultar. */
  readonly pasos: PrimerosPasos | null;
  readonly cargando: boolean;
  readonly pendientes: readonly PasoTaller[];
}

const SIN_PASOS: ContextoPasos = { pasos: null, cargando: false, pendientes: [] };
const Contexto = createContext<ContextoPasos>(SIN_PASOS);

/** Una sola consulta para el menú, el tablero y la pantalla de primeros pasos. */
export function ProveedorPrimerosPasos({ children }: { readonly children: React.ReactNode }) {
  const { api, estado } = useSesion();
  const esAdmin = estado.tipo === 'activa' && estado.sesion.usuario.rol === 'ADMIN';
  const [respuesta, setRespuesta] = useState<{ readonly pasos: PrimerosPasos | null } | null>(null);
  const terminado = respuesta?.pasos != null && pasosPendientes(respuesta.pasos).length === 0;

  useEffect(() => {
    if (!esAdmin || terminado) return;
    let ultima = 0;
    const cargar = () => {
      const esta = ++ultima;
      api('/configuracion/primeros-pasos', primerosPasos).then(
        (pasos) => esta === ultima && setRespuesta({ pasos }),
        // Es una ayuda: si falla, el taller sigue con su tablero de siempre.
        () => esta === ultima && setRespuesta((actual) => actual ?? { pasos: null }),
      );
    };
    cargar();
    // La sesión lo emite después de guardar algo: así cada paso se marca solo.
    window.addEventListener('tallerlab:pendientes-cambiaron', cargar);
    return () => {
      ultima = -1;
      window.removeEventListener('tallerlab:pendientes-cambiaron', cargar);
    };
  }, [api, esAdmin, terminado]);

  const valor = useMemo<ContextoPasos>(() => {
    if (!esAdmin) return SIN_PASOS;
    const pasos = respuesta?.pasos ?? null;
    return { pasos, cargando: respuesta === null, pendientes: pasos ? pasosPendientes(pasos) : [] };
  }, [esAdmin, respuesta]);

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export const usePrimerosPasos = (): ContextoPasos => useContext(Contexto);
