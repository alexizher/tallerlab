'use client';

import { sesionPlataforma } from '@tallerlab/contracts';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import Image from 'next/image';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { peticion } from '@/lib/api';
import { RUTA, textoError } from './comun';

export function Ingreso({ alEntrar }: { readonly alEntrar: (token: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [claveVisible, setClaveVisible] = useState(false);

  async function entrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    setError(null);
    setCargando(true);
    try {
      const sesion = await peticion(`${RUTA}/sesion`, sesionPlataforma, {
        metodo: 'POST',
        cuerpo: { email: datos.get('email'), password: datos.get('password') },
      });
      alEntrar(sesion.accessToken);
    } catch (fallo) {
      setError(textoError(fallo));
    } finally {
      setCargando(false);
    }
  }

  return (
    <main className="grid min-h-svh place-items-center px-4 py-6 sm:px-8 sm:py-12">
      <div className="grid w-full max-w-md overflow-hidden rounded-3xl border bg-card shadow-xl shadow-grafito/8 md:max-w-4xl md:grid-cols-2">
        <header className="relative isolate flex flex-col justify-between gap-6 overflow-hidden bg-linear-to-br from-grafito to-primary p-6 text-primary-foreground sm:p-8 md:min-h-116 md:p-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-32 -bottom-64 -z-10 hidden size-144 rounded-full border border-white/20 shadow-[0_0_0_44px_rgb(255_255_255_/_0.08),0_0_0_88px_rgb(255_255_255_/_0.05)] md:block"
          />
          <div className="flex items-center gap-3">
            <div className="grid size-11 place-items-center rounded-xl bg-white">
              <Image src="/icon-192.png" alt="" width={32} height={32} unoptimized />
            </div>
            <span className="font-heading text-2xl font-semibold">TallerLab</span>
          </div>
          <div className="space-y-2 md:mb-7">
            <h1 className="max-w-xs text-balance font-heading text-3xl leading-none font-semibold md:text-5xl">
              Administración de plataforma
            </h1>
            <p className="max-w-64 text-sm leading-relaxed text-white/85 md:text-base">
              Gestiona talleres, suscripciones y solicitudes de soporte.
            </p>
          </div>
        </header>
        <div className="grid content-center gap-6 px-6 py-7 sm:p-8 md:p-11">
          <div className="space-y-1">
            <h2
              id="titulo-ingreso-plataforma"
              className="font-heading text-3xl leading-tight font-semibold"
            >
              Iniciar sesión
            </h2>
            <p className="text-sm text-muted-foreground">Usa tu cuenta de superadministración.</p>
          </div>
          <form
            aria-labelledby="titulo-ingreso-plataforma"
            aria-busy={cargando}
            onSubmit={(e) => void entrar(e)}
            className="grid gap-4"
          >
            <div className="grid gap-1.5">
              <label htmlFor="correo-plataforma" className="text-sm font-semibold">
                Correo
              </label>
              <Input
                id="correo-plataforma"
                name="email"
                type="email"
                autoComplete="username"
                className="h-11 px-3"
                required
              />
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="clave-plataforma" className="text-sm font-semibold">
                Contraseña
              </label>
              <div className="relative">
                <Input
                  id="clave-plataforma"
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
                  className="absolute inset-y-0 right-0 h-full w-11 border-transparent bg-transparent text-muted-foreground"
                  aria-label={claveVisible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  aria-controls="clave-plataforma"
                  onClick={() => setClaveVisible((visible) => !visible)}
                >
                  {claveVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
                </Button>
              </div>
            </div>
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/20 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              >
                {error}
              </p>
            )}
            <Button
              type="submit"
              disabled={cargando}
              className="relative h-11 w-full font-semibold"
            >
              {cargando ? 'Entrando…' : 'Entrar'}
              {!cargando && <ArrowRight aria-hidden="true" className="absolute right-3 size-4" />}
            </Button>
          </form>
        </div>
      </div>
    </main>
  );
}
