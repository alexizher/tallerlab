'use client';

import { ProcedenciaPieza } from '@/components/propuestas/procedencia-pieza';

import type { ReciboOrden } from '@tallerlab/contracts';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatoPesos } from '@/lib/formato';
import {
  ANCHOS_TIRILLA,
  type AnchoTirilla,
  diaEnPalabras,
  fechaYHora,
  reglaDePagina,
  textoConcepto,
  textoMedio,
} from '@/lib/recibo';

/** Al imprimir solo sale la tirilla; el resto de la página se oculta. */
const ESTILO_IMPRESION = `
@media print {
  body * { visibility: hidden; }
  .recibo-tirilla, .recibo-tirilla * { visibility: visible; }
  .recibo-tirilla { position: absolute; left: 0; top: 0; box-shadow: none; }
}`;

/** Recibo en formato angosto para impresora térmica de 58 u 80 mm; el PDF sale del navegador. */
export function ReciboTirilla({ recibo }: { readonly recibo: ReciboOrden }) {
  const [ancho, setAncho] = useState<AnchoTirilla>(80);
  const { taller } = recibo;

  return (
    <section className="flex flex-col gap-4">
      <style>{`${reglaDePagina(ancho)}${ESTILO_IMPRESION}`}</style>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <label className="flex items-center gap-2 text-sm">
          Ancho del papel
          <select
            value={ancho}
            onChange={(e) => setAncho(e.target.value === '58' ? 58 : 80)}
            className="h-8 rounded-lg border border-input bg-background px-2"
          >
            {ANCHOS_TIRILLA.map((a) => (
              <option key={a} value={a}>
                {a} mm
              </option>
            ))}
          </select>
        </label>
        <Button size="lg" onClick={() => window.print()}>
          Imprimir recibo
        </Button>
        <p className="text-sm text-muted-foreground">
          Para guardarlo en PDF, elige &quot;Guardar como PDF&quot; como impresora.
        </p>
      </div>

      <article
        aria-label={`Recibo de la orden ${recibo.ordenNumero}`}
        style={{ width: `${ancho}mm` }}
        className="recibo-tirilla max-w-full self-start bg-white p-2 font-mono text-xs leading-snug text-black shadow-md"
      >
        <header className="flex flex-col items-center text-center">
          <h2 className="text-sm font-bold">{taller.nombre}</h2>
          {taller.razonSocial && <p>{taller.razonSocial}</p>}
          {taller.nit && <p>NIT {taller.nit}</p>}
          {taller.direccion && <p>{taller.direccion}</p>}
          {taller.whatsapp && <p>WhatsApp {taller.whatsapp}</p>}
        </header>

        <Separador />
        <p className="text-center font-bold">RECIBO DE ORDEN {recibo.ordenNumero}</p>
        <p>Entregada: {fechaYHora(recibo.entregadaEn)}</p>
        <p>
          Placa {recibo.placa}, {recibo.marca} {recibo.modelo}
        </p>
        <p>Km de entrada: {recibo.kmIngreso.toLocaleString('es-CO')}</p>

        <Separador />
        <ul className="flex flex-col gap-1">
          {recibo.lineas.map((l, i) => (
            <li key={i}>
              <p>{l.descripcion}</p>
              <p className="flex justify-between gap-2">
                <span>
                  {l.cantidad} x {formatoPesos(l.precioUnitario)}
                </span>
                <span>{formatoPesos(l.cantidad * l.precioUnitario)}</span>
              </p>
            </li>
          ))}
        </ul>
        <p className="mt-1 flex justify-between gap-2 border-t border-dashed border-black pt-1 text-sm font-bold">
          <span>TOTAL</span>
          <span>{formatoPesos(recibo.total)}</span>
        </p>

        <Separador />
        <p className="font-bold">Pagos</p>
        <ul className="flex flex-col gap-1">
          {recibo.pagos.map((p, i) => (
            <li key={i}>
              <p className="flex justify-between gap-2">
                <span>{textoConcepto(p.tipo)}</span>
                <span>
                  {p.tipo === 'DEVOLUCION' ? '-' : ''}
                  {formatoPesos(p.valor)}
                </span>
              </p>
              <p>
                {textoMedio(p)}, {fechaYHora(p.registradoEn)}
              </p>
              <p>Recibió: {p.recibidoPor}</p>
            </li>
          ))}
        </ul>
        {recibo.entregadoPor && <p className="mt-1">Entregó: {recibo.entregadoPor}</p>}

        {recibo.repuestos.length > 0 && (
          <>
            <Separador />
            <p className="font-bold">Garantía y próximo cambio</p>
            <ul className="flex flex-col gap-1">
              {recibo.repuestos.map((r, i) => (
                <li key={i}>
                  <p>{r.descripcion}</p>
                  <ProcedenciaPieza pieza={r} />
                  {r.garantiaHasta && <p>Garantía hasta el {diaEnPalabras(r.garantiaHasta)}</p>}
                  {r.proximoCambio && <p>{r.proximoCambio}</p>}
                </li>
              ))}
            </ul>
          </>
        )}

        {recibo.regresos.length > 0 && (
          <>
            <Separador />
            <p className="font-bold">Cuándo volver</p>
            <ul className="flex flex-col gap-1">
              {recibo.regresos.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
          </>
        )}

        <Separador />
        <p className="text-center">Este recibo no es factura electrónica.</p>
      </article>
    </section>
  );
}

function Separador() {
  return <hr className="my-2 border-t border-dashed border-black" />;
}
