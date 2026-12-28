'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { registrarError, registrarPagina } from '@/lib/registro';

/** Cuenta al registro qué páginas se abren y qué errores ve el navegador. */
export function RegistroInteracciones() {
  const ruta = usePathname();

  useEffect(() => {
    const alFallar = (evento: ErrorEvent) => registrarError(evento.error ?? evento.message);
    const alRechazar = (evento: PromiseRejectionEvent) => registrarError(evento.reason);
    window.addEventListener('error', alFallar);
    window.addEventListener('unhandledrejection', alRechazar);
    return () => {
      window.removeEventListener('error', alFallar);
      window.removeEventListener('unhandledrejection', alRechazar);
    };
  }, []);

  useEffect(() => registrarPagina(ruta), [ruta]);

  return null;
}
