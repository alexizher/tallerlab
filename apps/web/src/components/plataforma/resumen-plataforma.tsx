import { type ListadoPanelPlataforma, planTaller } from '@tallerlab/contracts';
import { CircleDollarSign, Clock3, Store } from 'lucide-react';
import { formatoPesos } from '@/lib/formato';
import { useNombresPlan } from './catalogo-contexto';

export function Resumen({ listado }: { readonly listado: ListadoPanelPlataforma }) {
  const nombres = useNombresPlan();
  const { porEstado, porPlan, ingresosMesCop } = listado.resumen;
  const total = Object.values(porEstado).reduce((suma, cantidad) => suma + cantidad, 0);
  return (
    <section
      className="grid grid-cols-2 gap-3 sm:grid-cols-3"
      aria-label="Resumen de la plataforma"
    >
      <div className="col-span-2 space-y-1 rounded-xl border bg-primary/5 p-3 sm:col-span-1 sm:space-y-2 sm:p-4">
        <CircleDollarSign className="hidden size-5 sm:block text-primary" aria-hidden />
        <h2 className="text-sm font-medium">Cobros aprobados este mes</h2>
        <p className="font-heading text-2xl font-semibold tabular-nums">
          {formatoPesos(ingresosMesCop)}{' '}
          <span className="text-xs font-medium text-muted-foreground">COP</span>
        </p>
      </div>
      <div className="space-y-1 rounded-xl border bg-card p-3 sm:space-y-2 sm:p-4">
        <Store className="hidden size-5 sm:block text-muted-foreground" aria-hidden />
        <h2 className="text-sm font-medium">Talleres registrados</h2>
        <p className="font-heading text-2xl font-semibold tabular-nums">{total}</p>
        <p className="text-xs text-muted-foreground">
          {planTaller.options.map((plan) => `${porPlan[plan]} ${nombres[plan]}`).join(' · ')}
        </p>
      </div>
      <div className="space-y-1 rounded-xl border bg-card p-3 sm:space-y-2 sm:p-4">
        <Clock3 className="hidden size-5 sm:block text-muted-foreground" aria-hidden />
        <h2 className="text-sm font-medium">Talleres en prueba</h2>
        <p className="font-heading text-2xl font-semibold tabular-nums">{porEstado.PRUEBA}</p>
        <p className="text-xs text-muted-foreground">
          {porEstado.EN_MORA} en mora · {porEstado.SOLO_LECTURA} en solo lectura
        </p>
      </div>
    </section>
  );
}
