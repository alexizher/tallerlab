import type { EstadoPanelTaller } from '@tallerlab/contracts';
import { ESTADOS } from './comun';

export function EstadoTaller({ estado }: { readonly estado: EstadoPanelTaller }) {
  const estilo = {
    ACTIVO: 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300',
    PRUEBA: 'bg-sky-500/12 text-sky-800 dark:text-sky-300',
    SOLO_LECTURA: 'bg-muted text-foreground',
    EN_MORA: 'bg-amber-500/16 text-amber-900 dark:text-amber-200',
    SUSPENDIDO: 'bg-destructive/10 text-destructive',
  }[estado];
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${estilo}`}>
      {ESTADOS[estado]}
    </span>
  );
}
