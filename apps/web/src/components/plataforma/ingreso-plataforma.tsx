'use client';

import { sesionPlataforma } from '@tallerlab/contracts';
import { ArrowRight, Eye, EyeOff } from 'lucide-react';
import Image from 'next/image';
import { type FormEvent, useState } from 'react';
import { MarcoIngreso } from '@/components/marco-ingreso';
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
    <MarcoIngreso
      logo={<Image src="/icon-192.png" alt="" width={32} height={32} unoptimized />}
      nombre="TallerLab"
      titulo="Administración de plataforma"
      texto="Gestiona talleres, suscripciones y solicitudes de soporte."
    >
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
        <Button type="submit" disabled={cargando} className="relative h-11 w-full font-semibold">
          {cargando ? 'Entrando…' : 'Entrar'}
          {!cargando && <ArrowRight aria-hidden="true" className="absolute right-3 size-4" />}
        </Button>
      </form>
    </MarcoIngreso>
  );
}
