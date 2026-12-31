import { cn } from '@/lib/utils';

/** Cambia lo que se ve dentro de una página; con muchas opciones se desliza de lado. */
export function Pestanas<T extends string>({
  nombre,
  opciones,
  actual,
  alElegir,
}: {
  readonly nombre: string;
  readonly opciones: readonly (readonly [id: T, texto: string])[];
  readonly actual: T;
  readonly alElegir: (id: T) => void;
}) {
  return (
    <div role="group" aria-label={nombre} className="flex gap-1 overflow-x-auto border-b">
      {opciones.map(([id, texto]) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === actual}
          onClick={() => alElegir(id)}
          className={cn(
            'min-h-11 shrink-0 cursor-pointer border-b-2 px-3 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring',
            id === actual
              ? 'border-primary text-foreground'
              : 'border-transparent text-muted-foreground hover:text-foreground',
          )}
        >
          {texto}
        </button>
      ))}
    </div>
  );
}
