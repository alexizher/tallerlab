'use client';

import { MIN_CLAVE } from '@tallerlab/contracts';
import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ErrorApi, peticion } from '@/lib/api';

const sinCambios = () => () => undefined;

interface Destino {
  readonly ruta: string;
  readonly entrada: string;
  readonly textoEntrar: string;
  readonly ayuda: string;
}

const TALLER: Destino = {
  ruta: '/auth/clave',
  entrada: '/entrar',
  textoEntrar: 'Entrar al taller',
  ayuda: 'pide uno nuevo con "¿Olvidaste tu contraseña?" en la pantalla de entrar.',
};

export function FormularioClave({ destino = TALLER }: { readonly destino?: Destino }) {
  // El token viene después de "#": el navegador no lo manda al servidor.
  const token = useSyncExternalStore(
    sinCambios,
    () => window.location.hash.slice(1),
    () => null,
  );
  const [error, setError] = useState<string | null>(null);
  const [lista, setLista] = useState(false);
  const [enviando, setEnviando] = useState(false);

  async function enviar(f: FormData) {
    const password = String(f.get('password'));
    if (password !== String(f.get('confirmacion'))) {
      setError('Las dos contraseñas no son iguales.');
      return;
    }
    setEnviando(true);
    setError(null);
    try {
      await peticion(destino.ruta, z.null(), { metodo: 'POST', cuerpo: { token, password } });
      // Ya usado, el enlace no sirve; igual se quita de la barra y del historial.
      history.replaceState(null, '', window.location.pathname);
      setLista(true);
    } catch (e) {
      setError(
        e instanceof ErrorApi && e.status === 429
          ? 'Demasiados intentos. Espera un minuto y vuelve a probar.'
          : e instanceof Error
            ? e.message
            : 'No se pudo guardar la contraseña.',
      );
      setEnviando(false);
    }
  }

  if (lista)
    return (
      <div role="status" className="flex flex-col gap-4">
        <p>Listo, ya tienes contraseña.</p>
        <Link
          href={destino.entrada}
          className="rounded-md bg-primary px-4 py-3 text-center font-medium text-primary-foreground hover:bg-primary/90"
        >
          {destino.textoEntrar}
        </Link>
      </div>
    );
  if (token === null) return <p className="text-muted-foreground">Cargando…</p>;
  if (!token)
    return (
      <p role="alert">
        Abre el enlace completo que te llegó al correo. Si no funciona, {destino.ayuda}
      </p>
    );

  return (
    <form action={enviar} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">Contraseña nueva</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_CLAVE}
          maxLength={200}
          required
        />
        <p className="text-sm text-muted-foreground">Mínimo {MIN_CLAVE} caracteres.</p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="confirmacion">Repítela</Label>
        <Input
          id="confirmacion"
          name="confirmacion"
          type="password"
          autoComplete="new-password"
          required
        />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={enviando}>
        {enviando ? 'Guardando…' : 'Guardar contraseña'}
      </Button>
    </form>
  );
}
