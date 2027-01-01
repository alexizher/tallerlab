import { cn } from '@/lib/utils';

/** Botón principal y campos de la tarjeta oscura: grandes, para tocar con las manos sucias. */
export const ACCION =
  'flex min-h-16 w-full items-center justify-center rounded-xl bg-white px-4 text-center text-xl font-medium text-grafito hover:bg-white/90 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring disabled:opacity-60';
export const SECUNDARIA =
  'flex min-h-11 w-full items-center justify-center px-3 text-center text-base text-white/80 underline-offset-4 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-sidebar-ring';
export const CAMPO =
  'min-h-12 w-full min-w-0 rounded-lg bg-white px-3 text-lg text-grafito placeholder:text-muted-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring';

interface Props {
  readonly titulo: string;
  readonly texto: string;
  readonly className?: string;
  readonly children?: React.ReactNode;
}

export function Tarjeta({ titulo, texto, className, children }: Props) {
  return (
    <section
      aria-labelledby="paso-actual"
      className={cn('flex flex-col gap-3 rounded-2xl bg-grafito p-5 text-white', className)}
    >
      <h1
        id="paso-actual"
        className="font-heading text-4xl leading-[1.05] font-semibold text-balance lg:text-5xl"
      >
        {titulo}
      </h1>
      <p className="text-lg leading-snug text-white/85">{texto}</p>
      {children}
    </section>
  );
}

export function ErrorPaso({ texto }: { readonly texto: string | null }) {
  if (!texto) return null;
  return (
    <p role="alert" className="rounded-lg bg-white px-3 py-2 text-destructive">
      {texto}
    </p>
  );
}
