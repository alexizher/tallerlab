'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Campo } from '@/components/configuracion/campo';
import { Button } from '@/components/ui/button';
import { ErrorApi } from '@/lib/api';
import { destinoTrasEntrar } from '@/lib/destino-tras-entrar';
import { useSesion } from '@/lib/sesion';

export function IngresoCodigo() {
  const { pedirCodigo, entrarConCodigo } = useSesion();
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function pedir(formulario: FormData) {
    const valor = String(formulario.get('email')).trim();
    try {
      await pedirCodigo(valor);
      setEmail(valor);
      setError(null);
    } catch (e) {
      setError(mensaje(e));
    }
  }

  async function entrar(formulario: FormData) {
    try {
      await entrarConCodigo(email!, String(formulario.get('codigo')).trim());
      router.replace(destinoTrasEntrar());
    } catch (e) {
      setError(mensaje(e));
    }
  }

  if (!email) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void pedir(new FormData(e.currentTarget));
        }}
        className="flex flex-col gap-4"
      >
        <Campo etiqueta="Tu correo" name="email" type="email" autoComplete="email" required />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="lg">
          Enviarme el enlace para entrar
        </Button>
        <p className="text-sm text-muted-foreground">
          ¿Primera vez?{' '}
          <Link href="/registro" className="font-medium text-primary underline">
            Crea tu cuenta
          </Link>
        </p>
      </form>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void entrar(new FormData(e.currentTarget));
      }}
      className="flex flex-col gap-4"
    >
      <p>
        Si <strong className="font-medium">{email}</strong> tiene cuenta, te llegó un enlace para
        entrar directamente. También puedes escribir el código de 6 números del correo. Ambos vencen
        en 10 minutos.
      </p>
      <Campo
        etiqueta="Código"
        name="codigo"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="\d{6}"
        maxLength={6}
        required
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg">
        Entrar
      </Button>
      <button
        type="button"
        className="self-start text-sm text-primary underline"
        onClick={() => setEmail(null)}
      >
        Usar otro correo
      </button>
    </form>
  );
}

function mensaje(e: unknown): string {
  if (e instanceof ErrorApi && e.status === 429) return 'Demasiados intentos. Espera un minuto.';
  return e instanceof Error ? e.message : 'No se pudo completar';
}
