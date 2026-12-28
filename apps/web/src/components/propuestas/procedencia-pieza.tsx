import {
  GARANTIA_INSTALACION,
  PROCEDENCIA_REPUESTO,
  type ProcedenciaRepuesto,
} from '@tallerlab/contracts';

export function ProcedenciaPieza({
  pieza,
}: {
  pieza: { procedencia?: ProcedenciaRepuesto | null; marca?: string | null };
}) {
  if (!pieza.procedencia) return null;
  return (
    <span className="block text-sm text-muted-foreground">
      {pieza.marca && `${pieza.marca} · `}
      {PROCEDENCIA_REPUESTO[pieza.procedencia]}
      {pieza.procedencia === 'TRAIDO_POR_CLIENTE' && (
        <span className="block">{GARANTIA_INSTALACION}</span>
      )}
    </span>
  );
}
