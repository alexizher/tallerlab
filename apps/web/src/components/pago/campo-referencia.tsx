import { referenciaPago } from '@tallerlab/contracts';
import { Input } from '@/components/ui/input';

/** Lo que hay que corregir en la referencia; null si está bien o vacía. */
export const errorReferencia = (valor: string): string | null =>
  referenciaPago.safeParse(valor).error?.issues[0]?.message ?? null;

/** Referencia de la transferencia, como la muestra el banco del taller. Sale en el recibo. */
export function CampoReferencia({
  valor,
  alCambiar,
}: {
  valor: string;
  alCambiar: (valor: string) => void;
}) {
  const error = errorReferencia(valor);
  return (
    <label className="flex max-w-sm flex-col gap-1.5 text-sm font-medium">
      Referencia de la transferencia (opcional)
      <Input
        value={valor}
        onChange={(e) => alCambiar(e.target.value)}
        maxLength={40}
        autoComplete="off"
        autoCapitalize="characters"
        aria-invalid={error !== null}
      />
      {error && <span className="text-xs font-normal text-destructive">{error}</span>}
    </label>
  );
}
