'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { destinoTrasEntrar } from '@/lib/destino-tras-entrar';
import { useSesion } from '@/lib/sesion';

export function AccesoCorreo() {
  const { estado, entrarConEnlace } = useSesion();
  const router = useRouter();
  const iniciado = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (iniciado.current || estado.tipo === 'cargando') return;
    iniciado.current = true;
    const token = window.location.hash.slice(1);
    // Retirar el secreto del historial antes de hacer peticiones o navegar.
    window.history.replaceState(null, '', window.location.pathname);
    void entrarConEnlace(token).then(
      () => router.replace(destinoTrasEntrar()),
      () => setError('Este enlace venció o ya se usó. Pide otro correo para entrar.'),
    );
  }, [estado.tipo, entrarConEnlace, router]);

  return error ? (
    <div className="flex flex-col gap-4">
      <p role="alert">{error}</p>
      <Link href="/ingresar" className="text-primary underline">
        Pedir otro enlace
      </Link>
    </div>
  ) : (
    <p role="status">Entrando a tu cuenta…</p>
  );
}
