'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

const ENCABEZADO = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

/** Celdas de un mes AAAA-MM: null para los huecos antes del día 1, de domingo a sábado. */
export function celdasDelMes(mes: string): (string | null)[] {
  const [anio, numero] = mes.split('-').map(Number) as [number, number];
  const primerDia = new Date(Date.UTC(anio, numero - 1, 1)).getUTCDay();
  const dias = new Date(Date.UTC(anio, numero, 0)).getUTCDate();
  return [
    ...Array.from({ length: primerDia }, () => null),
    ...Array.from({ length: dias }, (_, i) => `${mes}-${String(i + 1).padStart(2, '0')}`),
  ];
}

export function moverMes(mes: string, delta: number): string {
  const [anio, numero] = mes.split('-').map(Number) as [number, number];
  const fecha = new Date(Date.UTC(anio, numero - 1 + delta, 1));
  return fecha.toISOString().slice(0, 7);
}

interface Props {
  readonly mes: string;
  readonly elegida: string;
  /** Días con horas libres; null mientras carga. */
  readonly disponibles: ReadonlySet<string> | null;
  readonly cerrados: ReadonlyMap<string, string>;
  readonly primerMes: string;
  readonly ultimoMes: string;
  readonly alCambiarMes: (mes: string) => void;
  readonly alElegir: (fecha: string) => void;
}

/** Mes completo: días libres resaltados, cerrados tachados y llenos en gris. */
export function CalendarioMes({
  mes,
  elegida,
  disponibles,
  cerrados,
  primerMes,
  ultimoMes,
  alCambiarMes,
  alElegir,
}: Props) {
  const nombreMes = `${MESES[Number(mes.slice(5, 7)) - 1]} ${mes.slice(0, 4)}`;
  return (
    <div className="flex flex-col gap-3 rounded-xl bg-card p-4">
      <div className="flex items-center justify-between">
        <button
          type="button"
          aria-label="Mes anterior"
          disabled={mes <= primerMes}
          onClick={() => alCambiarMes(moverMes(mes, -1))}
          className="rounded-full p-2 hover:bg-muted disabled:opacity-30"
        >
          <ChevronLeft className="size-5" />
        </button>
        <p className="font-heading text-lg font-semibold" aria-live="polite">
          {nombreMes}
        </p>
        <button
          type="button"
          aria-label="Mes siguiente"
          disabled={mes >= ultimoMes}
          onClick={() => alCambiarMes(moverMes(mes, 1))}
          className="rounded-full p-2 hover:bg-muted disabled:opacity-30"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-sm">
        {ENCABEZADO.map((d) => (
          <span key={d} className="py-1 text-xs font-medium text-muted-foreground">
            {d}
          </span>
        ))}
        {celdasDelMes(mes).map((dia, i) => {
          if (!dia) return <span key={`hueco-${i}`} />;
          const motivo = cerrados.get(dia);
          const libre = disponibles?.has(dia) ?? false;
          const numero = Number(dia.slice(8));
          return (
            <button
              key={dia}
              type="button"
              disabled={!libre}
              aria-pressed={dia === elegida}
              aria-label={`${numero}${motivo ? `, cerrado: ${motivo}` : libre ? ', con horas libres' : ', sin horas'}`}
              title={motivo}
              onClick={() => alElegir(dia)}
              className={cn(
                'mx-auto flex size-10 items-center justify-center rounded-full tabular-nums transition-colors',
                libre && 'bg-primary/15 font-medium hover:bg-primary/30',
                dia === elegida && 'bg-primary text-primary-foreground hover:bg-primary',
                !libre && dia !== elegida && 'text-muted-foreground/60',
                motivo && 'line-through',
              )}
            >
              {numero}
            </button>
          );
        })}
      </div>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>
          <span className="mr-1 inline-block size-3 rounded-full bg-primary/15 align-middle" />
          Con horas libres
        </span>
        <span className="line-through">Cerrado</span>
        <span className="opacity-60">Sin horas</span>
      </p>
    </div>
  );
}
