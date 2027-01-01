'use client';

import { sesionPlataforma } from '@tallerlab/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { peticion } from '@/lib/api';
import { crearRenovador, esFallaPasajera, recuperarConPaciencia } from '@/lib/renovacion';
import { RUTA } from './comun';

/** El acceso dura 15 minutos: se renueva antes para no perder lo que se esté escribiendo. */
const RENOVAR_CADA_MS = 10 * 60_000;
const LIMITE_MS = 15_000;

const pedirAcceso = crearRenovador(async () => {
  const opciones = { metodo: 'POST', limiteMs: LIMITE_MS } as const;
  return (await peticion(`${RUTA}/sesion/renovar`, sesionPlataforma, opciones)).accessToken;
});

/** `undefined` mientras se averigua si hay sesión; `null` si hay que entrar. */
export function useSesionPlataforma() {
  const [token, setToken] = useState<string | null | undefined>(undefined);
  // Sube al entrar o salir: una renovación pedida antes ya no se aplica.
  const generacion = useRef(0);

  const cambiar = useCallback((nuevo: string | null) => {
    generacion.current += 1;
    setToken(nuevo);
  }, []);

  const renovar = useCallback(async () => {
    const pedidaEn = generacion.current;
    try {
      const nuevo = await pedirAcceso();
      if (generacion.current === pedidaEn) setToken(nuevo);
    } catch (fallo) {
      // Un corte de red no cierra la sesión: el siguiente intento la renueva.
      if (generacion.current === pedidaEn && !esFallaPasajera(fallo)) setToken(null);
    }
  }, []);

  const salir = useCallback(async () => {
    await peticion(`${RUTA}/sesion/salir`, z.null(), { metodo: 'POST', limiteMs: LIMITE_MS });
    cambiar(null);
  }, [cambiar]);

  useEffect(() => {
    const control = new AbortController();
    const terminar = (nuevo: string | null) => {
      if (!control.signal.aborted) setToken(nuevo);
    };
    recuperarConPaciencia(pedirAcceso, control.signal).then(terminar, () => terminar(null));
    return () => control.abort();
  }, []);

  const activa = Boolean(token);
  useEffect(() => {
    if (!activa) return;
    const reloj = setInterval(() => void renovar(), RENOVAR_CADA_MS);
    return () => clearInterval(reloj);
  }, [activa, renovar]);

  return { token, entrar: cambiar, renovar, salir };
}
