import type { ResumenPagos } from '@tallerlab/contracts';
import { formatoPesos } from '@/lib/formato';

/** Total de la orden, lo que ya se pagó (con su concepto) y el saldo. */
export function DetallePagos({ resumen }: { resumen: ResumenPagos }) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <dl className="flex flex-col gap-1">
        <div className="flex justify-between gap-2">
          <dt>Total</dt>
          <dd className="tabular-nums">{formatoPesos(resumen.total)}</dd>
        </div>
        {resumen.pagos.map((p) => (
          <div key={p.id} className="flex justify-between gap-2 text-muted-foreground">
            <dt>{p.concepto}</dt>
            <dd className="tabular-nums">
              {p.tipo === 'DEVOLUCION' ? '+' : '-'}
              {formatoPesos(p.valor)}
            </dd>
          </div>
        ))}
        <div className="flex justify-between gap-2 border-t border-border pt-1 font-semibold">
          <dt>Saldo</dt>
          <dd className="tabular-nums">{formatoPesos(resumen.saldo)}</dd>
        </div>
      </dl>
      {resumen.aFavor > 0 && (
        <p className="font-medium text-estado-alerta">
          A favor del cliente: {formatoPesos(resumen.aFavor)}
        </p>
      )}
    </div>
  );
}
