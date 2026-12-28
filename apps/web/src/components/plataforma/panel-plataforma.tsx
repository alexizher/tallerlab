'use client';

import { type CatalogoPanel, catalogoPanel } from '@tallerlab/contracts';
import { useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ErrorApi, peticion } from '@/lib/api';
import { ProveedorNombresPlan } from './catalogo-contexto';
import { CatalogoPlataforma } from './catalogo-plataforma';
import { RUTA, textoError } from './comun';
import { Ingreso } from './ingreso-plataforma';
import { ModelosPlataforma } from './modelos-plataforma';
import { Talleres } from './talleres-plataforma';

const SECCIONES = [
  ['talleres', 'Talleres'],
  ['catalogo', 'Planes y prueba'],
  ['modelos', 'Modelos'],
] as const;

export function PanelPlataforma() {
  const [token, setToken] = useState<string | null>(null);
  const salir = useCallback(() => setToken(null), []);
  if (!token) return <Ingreso alEntrar={setToken} />;
  return <Administracion token={token} salir={salir} />;
}

function Administracion({ token, salir }: { readonly token: string; readonly salir: () => void }) {
  const [seccion, setSeccion] = useState<(typeof SECCIONES)[number][0]>('talleres');
  const [catalogo, setCatalogo] = useState<CatalogoPanel | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    peticion(`${RUTA}/catalogo`, catalogoPanel, { token }).then(
      (datos) => {
        if (vigente) setCatalogo(datos);
      },
      (fallo: unknown) => {
        if (!vigente) return;
        if (fallo instanceof ErrorApi && fallo.status === 401) salir();
        else setError(textoError(fallo));
      },
    );
    return () => {
      vigente = false;
    };
  }, [salir, token]);

  return (
    <main className="mx-auto w-full max-w-screen-2xl space-y-6 px-4 py-5 sm:px-8 sm:py-7">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b pb-5">
        <div>
          <p className="text-sm font-semibold text-muted-foreground">TallerLab</p>
          <h1 className="font-heading text-2xl font-semibold tracking-tight sm:text-3xl">
            Administración de plataforma
          </h1>
        </div>
        <Button type="button" variant="outline" onClick={salir}>
          Cerrar sesión
        </Button>
      </header>
      <nav aria-label="Secciones del panel" className="flex flex-wrap gap-2">
        {SECCIONES.map(([id, nombre]) => (
          <Button
            key={id}
            type="button"
            variant={seccion === id ? 'default' : 'outline'}
            aria-current={seccion === id ? 'page' : undefined}
            onClick={() => setSeccion(id)}
          >
            {nombre}
          </Button>
        ))}
      </nav>
      <ProveedorNombresPlan catalogo={catalogo}>
        {seccion === 'talleres' && <Talleres token={token} salir={salir} />}
        {seccion === 'modelos' && <ModelosPlataforma token={token} salir={salir} />}
        {seccion === 'catalogo' &&
          (catalogo ? (
            <CatalogoPlataforma
              catalogo={catalogo}
              token={token}
              salir={salir}
              alCambiar={setCatalogo}
            />
          ) : (
            <p role={error ? 'alert' : 'status'}>{error ?? 'Cargando planes…'}</p>
          ))}
      </ProveedorNombresPlan>
    </main>
  );
}
