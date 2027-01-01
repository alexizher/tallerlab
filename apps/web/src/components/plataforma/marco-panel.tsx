'use client';

import { CreditCard, LogOut, type LucideIcon, Store, UserCog, Wrench } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { cn } from '@/lib/utils';
import type { SeccionPanel } from './ubicacion-panel';

const SECCIONES: readonly (readonly [SeccionPanel, string, LucideIcon])[] = [
  ['talleres', 'Talleres', Store],
  ['catalogo', 'Planes y prueba', CreditCard],
  ['modelos', 'Modelos', Wrench],
  ['usuarios', 'Usuarios', UserCog],
];

const CLASE =
  'flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-md px-2 text-left text-sm whitespace-nowrap transition-colors hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sidebar-ring md:gap-3 md:px-3 md:text-base';

/** Menú del panel: barra lateral en el computador y fila deslizable en el celular. */
export function MarcoPanel({
  seccion,
  alIr,
  cerrarSesion,
  children,
}: {
  readonly seccion: SeccionPanel;
  readonly alIr: (seccion: SeccionPanel) => void;
  readonly cerrarSesion: () => Promise<void>;
  readonly children: ReactNode;
}) {
  const [errorAlSalir, setErrorAlSalir] = useState(false);
  return (
    <div className="flex min-h-svh flex-col md:flex-row">
      <header className="sticky top-0 z-30 grid shrink-0 grid-cols-[1fr_auto] items-center gap-1 bg-sidebar p-2 text-sidebar-foreground md:flex md:h-dvh md:w-56 md:flex-col md:items-stretch md:gap-4 md:overflow-y-auto md:p-3">
        <h1 className="sr-only">Administración de plataforma</h1>
        <p className="px-2 font-heading text-xl font-semibold text-white md:px-3 md:py-2">
          TallerLab
        </p>
        <nav
          aria-label="Secciones del panel"
          className="col-span-2 row-start-2 flex gap-1 overflow-x-auto md:flex-col"
        >
          {SECCIONES.map(([id, nombre, Icono]) => (
            <button
              key={id}
              type="button"
              aria-current={seccion === id ? 'page' : undefined}
              onClick={() => alIr(id)}
              className={cn(CLASE, seccion === id && 'bg-sidebar-accent font-medium text-white')}
            >
              <Icono aria-hidden className="hidden size-5 shrink-0 md:block" />
              {nombre}
            </button>
          ))}
        </nav>
        <button
          type="button"
          className={cn(CLASE, 'md:mt-auto')}
          onClick={() => {
            setErrorAlSalir(false);
            cerrarSesion().catch(() => setErrorAlSalir(true));
          }}
        >
          <LogOut aria-hidden className="size-5 shrink-0" />
          Cerrar sesión
        </button>
      </header>
      <main className="min-w-0 grow px-4 py-5 sm:px-8 sm:py-7">
        <div className="mx-auto max-w-6xl space-y-5">
          {errorAlSalir && (
            <p role="alert" className="text-sm text-destructive">
              No se pudo cerrar la sesión. Intenta otra vez.
            </p>
          )}
          {children}
        </div>
      </main>
    </div>
  );
}
