'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { esPersonal } from '@/lib/roles';
import { useSesion } from '@/lib/sesion';

/** Muestra el contenido solo al personal del taller; si no hay sesión, lleva a /entrar. */
export function RequierePersonal({ children }: { children: React.ReactNode }) {
  const { estado } = useSesion();
  const router = useRouter();

  useEffect(() => {
    if (estado.tipo === 'anonimo') router.replace('/entrar');
  }, [estado, router]);

  if (estado.tipo !== 'activa') {
    return <p className="p-6 text-muted-foreground">Cargando…</p>;
  }
  if (!esPersonal(estado.sesion.usuario.rol)) {
    return <p className="p-6">Esta sección es para el personal del taller.</p>;
  }
  return children;
}
