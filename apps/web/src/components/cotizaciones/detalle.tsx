import {
  PROCEDENCIA_REPUESTO,
  type CotizacionPublica,
  type EstadoCotizacion,
} from '@tallerlab/contracts';
import { fechaYHora } from '@/lib/recibo';

export const ESTADO_COTIZACION: Record<EstadoCotizacion, string> = {
  ENVIADA: 'Enviada',
  ACEPTADA: 'Aceptada',
  RECHAZADA: 'Rechazada',
  VENCIDA: 'Vencida',
  CONVERTIDA: 'Convertida',
};

const pesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' });

export function DetalleCotizacion({ cotizacion }: { readonly cotizacion: CotizacionPublica }) {
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {ESTADO_COTIZACION[cotizacion.estado]} · Vigencia hasta {fechaYHora(cotizacion.venceEn)}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr>
              <th>Concepto</th>
              <th>Cantidad</th>
              <th>Precio unitario</th>
            </tr>
          </thead>
          <tbody>
            {cotizacion.lineas.map((linea, i) => (
              <tr key={i} className="border-t">
                <td className="py-2 pr-3">
                  {linea.descripcion}
                  <span className="block text-xs text-muted-foreground">
                    {linea.procedencia ? PROCEDENCIA_REPUESTO[linea.procedencia] : 'Mano de obra'}
                  </span>
                </td>
                <td className="pr-3 tabular-nums">{linea.cantidad}</td>
                <td className="tabular-nums">{pesos.format(linea.precioUnitario)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-right font-semibold">Total {pesos.format(cotizacion.total)}</p>
      {cotizacion.notas && <p className="whitespace-pre-wrap text-sm">{cotizacion.notas}</p>}
    </div>
  );
}
