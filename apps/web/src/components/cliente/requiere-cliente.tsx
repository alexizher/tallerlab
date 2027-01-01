'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { recordarPagina } from '@/lib/destino-tras-entrar';
import { useSesion } from '@/lib/sesion';

const NOMBRE_ROL: Record<string, string> = {
  ADMIN: 'administrador',
  RECEPCION: 'recepción',
  MECANICO: 'mecánico',
};

/**
 * El navegador guarda una sola sesión. Si está abierta la del taller, se dice en vez de
 * mandar al tablero sin explicación: así se ve por qué no aparece "Mi moto".
 */
export function RequiereCliente({ children }: { children: React.ReactNode }) {
  const { estado, salir } = useSesion();
  const router = useRouter();

  useEffect(() => {
    if (estado.tipo !== 'anonimo') return;
    recordarPagina(window.location.pathname + window.location.hash);
    router.replace('/ingresar');
  }, [estado, router]);

  if (estado.tipo === 'activa' && estado.sesion.usuario.rol !== 'CLIENTE') {
    return (
      <div className="flex flex-col gap-4">
        <p>
          En este navegador está abierta la cuenta del taller (
          {NOMBRE_ROL[estado.sesion.usuario.rol]}). Para ver tu vehículo como cliente, sal primero.
        </p>
        <Button
          size="lg"
          onClick={async () => {
            await salir();
            router.replace('/ingresar');
          }}
        >
          Salir y entrar como cliente
        </Button>
        <Button variant="outline" size="lg" onClick={() => router.replace('/taller')}>
          Volver al taller
        </Button>
      </div>
    );
  }
  if (estado.tipo !== 'activa') return <p className="text-muted-foreground">Cargando…</p>;
  return children;
}
