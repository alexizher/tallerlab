import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface Props {
  readonly logo: ReactNode;
  readonly nombre: string;
  readonly titulo: string;
  readonly texto: string;
  /** Con un color propio, el degradado sale de ese color y el texto sigue legible. */
  readonly colorPropio?: boolean;
  readonly children: ReactNode;
}

/** Pantalla de ingreso: la marca a un lado y el formulario al otro. */
export function MarcoIngreso({
  logo,
  nombre,
  titulo,
  texto,
  colorPropio = false,
  children,
}: Props) {
  return (
    <main className="grid min-h-svh place-items-center px-4 py-6 sm:px-8 sm:py-12">
      <div className="grid w-full max-w-md overflow-hidden rounded-3xl border bg-card shadow-xl shadow-grafito/8 md:max-w-4xl md:grid-cols-2">
        <header
          className={cn(
            'relative isolate flex min-w-0 flex-col justify-between gap-6 overflow-hidden bg-linear-to-br to-primary p-6 text-primary-foreground sm:p-8 md:min-h-116 md:p-10',
            colorPropio ? 'from-[color-mix(in_srgb,var(--primary)_82%,black)]' : 'from-grafito',
          )}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-32 -bottom-64 -z-10 hidden size-144 rounded-full border border-white/20 shadow-[0_0_0_44px_rgb(255_255_255_/_0.08),0_0_0_88px_rgb(255_255_255_/_0.05)] md:block"
          />
          <div className="flex items-center gap-3">
            <div className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-white">
              {logo}
            </div>
            <span className="min-w-0 font-heading text-2xl font-semibold wrap-break-word">
              {nombre}
            </span>
          </div>
          <div className="space-y-2 md:mb-7">
            <h1 className="max-w-xs text-balance font-heading text-3xl leading-none font-semibold wrap-break-word md:text-5xl">
              {titulo}
            </h1>
            <p className="max-w-64 text-sm leading-relaxed opacity-90 wrap-break-word md:text-base">
              {texto}
            </p>
          </div>
        </header>
        <div className="grid content-center gap-6 px-6 py-7 sm:p-8 md:p-11">{children}</div>
      </div>
    </main>
  );
}
