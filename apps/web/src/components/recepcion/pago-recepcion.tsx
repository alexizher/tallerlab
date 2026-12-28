'use client';

import { MEDIOS_RECEPCION } from '@tallerlab/contracts';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NOMBRE_METODO, type PagoRecepcion } from '@/lib/pagos';
import { cn } from '@/lib/utils';

interface Props {
  readonly valor: PagoRecepcion;
  readonly alCambiar: (valor: PagoRecepcion) => void;
}

/** Cómo piensa pagar el cliente y, si deja plata, el anticipo con su medio. */
export function PagoEnRecepcion({ valor, alCambiar }: Props) {
  return (
    <section className="grid gap-6 sm:grid-cols-2">
      <fieldset className="flex min-w-0 flex-col gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">¿Cómo va a pagar?</legend>
        <Selector
          etiqueta="Cómo va a pagar"
          elegido={valor.medioPrevisto}
          alElegir={(medioPrevisto) => alCambiar({ ...valor, medioPrevisto })}
        />
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="anticipo">Anticipo (opcional)</Label>
        <Input
          id="anticipo"
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          placeholder="0"
          value={valor.anticipo}
          onChange={(e) => alCambiar({ ...valor, anticipo: e.target.value })}
          className="h-12 text-lg"
        />
        {Number(valor.anticipo) > 0 && (
          <Selector
            etiqueta="Medio del anticipo"
            elegido={valor.metodoAnticipo}
            alElegir={(metodoAnticipo) => alCambiar({ ...valor, metodoAnticipo })}
          />
        )}
      </div>
    </section>
  );
}

function Selector({
  etiqueta,
  elegido,
  alElegir,
}: {
  etiqueta: string;
  elegido: (typeof MEDIOS_RECEPCION)[number] | null;
  alElegir: (medio: (typeof MEDIOS_RECEPCION)[number]) => void;
}) {
  return (
    <div role="group" aria-label={etiqueta} className="flex rounded-lg bg-muted p-1">
      {MEDIOS_RECEPCION.map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={elegido === m}
          onClick={() => alElegir(m)}
          className={cn(
            'flex-1 rounded-md py-2.5 text-sm',
            elegido === m && 'bg-card font-semibold shadow-sm',
          )}
        >
          {NOMBRE_METODO[m]}
        </button>
      ))}
    </div>
  );
}
