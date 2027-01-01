import {
  faltaPiezaDelCliente,
  GARANTIA_INSTALACION,
  PROCEDENCIA_REPUESTO,
  type ProcedenciaRepuesto,
} from '@tallerlab/contracts';

export function ProcedenciaPieza({
  pieza,
}: {
  pieza: {
    procedencia?: ProcedenciaRepuesto | null;
    marca?: string | null;
    piezaEntregadaEn?: string | null;
  };
}) {
  if (!pieza.procedencia) return null;
  // Solo las propuestas dicen si la pieza llegó; en las demás listas ya está instalada.
  const porLlegar = pieza.piezaEntregadaEn === null && faltaPiezaDelCliente(pieza);
  return (
    <span className="block text-sm text-muted-foreground">
      {pieza.marca && `${pieza.marca} · `}
      {porLlegar ? 'Lo trae el cliente' : PROCEDENCIA_REPUESTO[pieza.procedencia]}
      {pieza.procedencia === 'TRAIDO_POR_CLIENTE' && (
        <span className="block">{GARANTIA_INSTALACION}</span>
      )}
    </span>
  );
}
