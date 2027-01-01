'use client';

import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { z } from 'zod';
import { ErrorApi, peticion } from '@/lib/api';
import { useSesion } from '@/lib/sesion';

export function FormularioEntrar() {
  const { entrarPersonal } = useSesion();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [claveVisible, setClaveVisible] = useState(false);
  const [email, setEmail] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);

  async function olvide() {
    setError(null);
    if (!email.includes('@')) {
      setAviso('Escribe tu correo arriba y vuelve a tocar el enlace.');
      return;
    }
    try {
      await peticion('/auth/olvide-clave', z.null(), { metodo: 'POST', cuerpo: { email } });
      setAviso(`Si ${email} es del taller, le llegó un enlace para poner una contraseña nueva.`);
    } catch (e) {
      setAviso(
        e instanceof ErrorApi && e.status === 429
          ? 'Demasiados intentos. Espera un minuto y vuelve a probar.'
          : e instanceof Error
            ? e.message
            : 'No se pudo enviar el enlace. Intenta de nuevo en un momento.',
      );
    }
  }

  async function enviar(formulario: FormData) {
    setEnviando(true);
    setError(null);
    try {
      await entrarPersonal(String(formulario.get('email')), String(formulario.get('password')));
      router.replace('/taller');
    } catch (e) {
      setError(
        e instanceof ErrorApi && e.status === 429
          ? 'Demasiados intentos. Espera un minuto y vuelve a probar.'
          : e instanceof Error
            ? e.message
            : 'No se pudo iniciar sesión.',
      );
      setEnviando(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void enviar(new FormData(e.currentTarget));
      }}
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="email">Correo</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          className="h-11 px-3"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">Contraseña</Label>
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={claveVisible ? 'text' : 'password'}
            autoComplete="current-password"
            className="h-11 pr-12 pl-3"
            required
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute inset-y-0 right-0 h-full w-11"
            aria-label={claveVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            aria-controls="password"
            onClick={() => setClaveVisible((visible) => !visible)}
          >
            {claveVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={enviando} className="relative h-11 w-full font-semibold">
        {enviando ? 'Entrando…' : 'Entrar'}
        {!enviando && <ArrowRight aria-hidden="true" className="absolute right-3 size-4" />}
      </Button>
      <button
        type="button"
        onClick={() => void olvide()}
        className="self-start text-sm text-foreground underline decoration-primary underline-offset-4"
      >
        ¿Olvidaste tu contraseña?
      </button>
      {aviso && (
        <p role="status" className="text-sm text-muted-foreground">
          {aviso}
        </p>
      )}
    </form>
  );
}
