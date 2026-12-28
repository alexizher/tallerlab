import type { CajaIngresos } from '@tallerlab/contracts';
import { formatoPesos } from '@/lib/formato';
import { NOMBRE_METODO } from '@/lib/pagos';

const fechaHora = new Intl.DateTimeFormat('es-CO', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Bogota',
});

/** Plata que entró en el rango, por medio y movimiento por movimiento, para cuadrar caja. */
export function Caja({ caja }: { readonly caja: CajaIngresos }) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-heading text-xl font-semibold">Caja</h2>
      <p className="text-sm text-muted-foreground">
        Cuenta cada pago el día que entró, también los anticipos.
      </p>
      <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {caja.porMedio.map((m) => (
          <div key={m.metodo} className="rounded-md border p-3">
            <dt className="text-sm text-muted-foreground">{NOMBRE_METODO[m.metodo]}</dt>
            <dd className="text-xl font-semibold">{formatoPesos(m.total)}</dd>
          </div>
        ))}
        <div className="rounded-md border p-3">
          <dt className="text-sm text-muted-foreground">Total en caja</dt>
          <dd className="text-xl font-semibold">{formatoPesos(caja.total)}</dd>
        </div>
      </dl>
      {caja.movimientos.length === 0 ? (
        <p className="text-sm text-muted-foreground">No entraron pagos en el rango.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr>
                <th className="py-1">Fecha</th>
                <th className="py-1">Orden</th>
                <th className="py-1">Concepto</th>
                <th className="py-1">Medio</th>
                <th className="py-1">Valor</th>
                <th className="py-1">Registró</th>
              </tr>
            </thead>
            <tbody>
              {caja.movimientos.map((m, i) => (
                <tr key={`${m.registradoEn}-${m.ordenNumero}-${i}`} className="border-t">
                  <td className="py-1">{fechaHora.format(new Date(m.registradoEn))}</td>
                  <td className="py-1">{m.ordenNumero}</td>
                  <td className="py-1">{m.concepto}</td>
                  <td className="py-1">{NOMBRE_METODO[m.metodo]}</td>
                  <td className="py-1 tabular-nums">{formatoPesos(m.valor)}</td>
                  <td className="py-1">{m.registradoPor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
