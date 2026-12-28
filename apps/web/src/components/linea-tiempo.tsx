import type { PasoHistorial } from '@tallerlab/contracts';
import { fechaDe, formatoDia, formatoHora } from '@/lib/fechas';
import { ESTADO } from '@/lib/estados-orden';
import { cn } from '@/lib/utils';

/** Línea de tiempo de la orden, de lo más reciente a lo más antiguo. */
export function LineaTiempo({
  pasos,
  para,
}: {
  pasos: readonly PasoHistorial[];
  para: 'taller' | 'cliente';
}) {
  const recientes = [...pasos].reverse();
  return (
    <ol className="flex flex-col">
      {recientes.map((paso, i) => (
        <li key={`${paso.a}-${paso.en}`} className="grid grid-cols-[1.25rem_1fr] gap-x-3">
          <span className="flex flex-col items-center">
            <span
              className={cn('mt-1.5 size-3 rounded-full', i === 0 ? 'bg-primary' : 'bg-border')}
            />
            {i < recientes.length - 1 && <span className="w-px flex-1 bg-border" />}
          </span>
          <span className="pb-5">
            <span className={cn('block', i === 0 ? 'font-semibold' : 'text-muted-foreground')}>
              {ESTADO[paso.a][para]}
            </span>
            <span className="block text-sm text-muted-foreground first-letter:uppercase">
              {formatoDia(fechaDe(paso.en))}, {formatoHora(paso.en)}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
