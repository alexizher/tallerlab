'use client';

import {
  type ResumenOrden,
  type ResumenPagos,
  resumenOrden,
  resumenPagos,
} from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { Firma } from '@/components/recepcion/firma';
import { Button } from '@/components/ui/button';
import { abrirComprobante } from '@/lib/abrir-comprobante';
import { formatoPesos } from '@/lib/formato';
import { useSesion } from '@/lib/sesion';
import { MEDIOS_CIERRE, NOMBRE_METODO, sinSaldo, textoBotonCobro, textoPagada } from '@/lib/pagos';
import { cn } from '@/lib/utils';
import { DevolverSaldo } from './devolver-saldo';
import { CampoReferencia, errorReferencia } from './campo-referencia';
import { DetallePagos } from './resumen-pagos';

/** Recepción confirma el pago y entrega la moto con la firma del cliente. */
export function CierreTaller({
  orden,
  alCambiar,
}: {
  orden: ResumenOrden;
  alCambiar: (o: ResumenOrden) => void;
}) {
  const { api, archivo } = useSesion();
  const [metodo, setMetodo] = useState<(typeof MEDIOS_CIERRE)[number]>('BREB');
  const [referencia, setReferencia] = useState('');
  const [firma, setFirma] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorPagos, setErrorPagos] = useState<string | null>(null);
  const [pagosDe, setPagosDe] = useState<{ version: number; pagos: ResumenPagos } | null>(null);
  // Los pagos de una versión anterior no se muestran: llegan los nuevos o no hay nada.
  const pagos = pagosDe?.version === orden.version ? pagosDe.pagos : null;
  const conPagos = ['LISTA_PARA_ENTREGA', 'PAGADA', 'CANCELADA'].includes(orden.estado);

  useEffect(() => {
    if (!conPagos) return;
    const version = orden.version;
    api(`/ordenes/${orden.id}/pagos`, resumenPagos).then(
      (p) => {
        setPagosDe({ version, pagos: p });
        setErrorPagos(null);
      },
      () => setErrorPagos('No se pudieron cargar los pagos de la orden.'),
    );
  }, [api, orden.id, orden.version, conPagos]);

  async function verComprobante() {
    try {
      abrirComprobante(
        await archivo(`/ordenes/${orden.id}/comprobante`),
        `comprobante-orden-${orden.numero}.pdf`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo abrir el comprobante');
    }
  }

  async function pagar() {
    try {
      alCambiar(
        await api(`/ordenes/${orden.id}/pago`, resumenOrden, {
          metodo: 'POST',
          cuerpo: {
            metodo,
            version: orden.version,
            ...(metodo === 'BREB' && referencia.trim() ? { referencia: referencia.trim() } : {}),
          },
        }),
      );
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el pago');
    }
  }

  /** La devolución sube la versión de la orden: se recarga para que los pagos se lean de nuevo. */
  async function recargarOrden() {
    try {
      alCambiar(await api(`/ordenes/${orden.id}`, resumenOrden));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo recargar la orden');
    }
  }

  async function entregar() {
    if (!firma) return;
    const datos = new FormData();
    datos.append('version', String(orden.version));
    datos.append('firma', firma, 'firma.png');
    try {
      alCambiar(
        await api(`/ordenes/${orden.id}/entrega`, resumenOrden, { metodo: 'POST', cuerpo: datos }),
      );
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo entregar');
    }
  }

  const aviso = error ?? errorPagos;

  if (orden.estado === 'LISTA_PARA_ENTREGA') {
    if (!pagos) return aviso ? <p role="alert">{aviso}</p> : null;
    const nadaQueCobrar = sinSaldo(pagos);
    const faltaComprobante = !nadaQueCobrar && metodo === 'BREB' && !orden.tieneComprobante;
    return (
      <section className="flex flex-col gap-4 rounded-xl bg-card p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-heading text-xl font-semibold">Cobrar</h2>
          <p className="font-heading text-3xl font-bold tabular-nums">
            {formatoPesos(pagos.saldo)}
          </p>
        </div>
        <DetallePagos resumen={pagos} />
        {pagos.aFavor > 0 && (
          <DevolverSaldo
            ordenId={orden.id}
            aFavor={pagos.aFavor}
            alRegistrar={() => void recargarOrden()}
          />
        )}
        {nadaQueCobrar ? (
          <p className="text-sm">Los anticipos cubren la orden: no hay saldo que cobrar.</p>
        ) : (
          <MedioDeCobro
            orden={orden}
            metodo={metodo}
            alCambiarMetodo={setMetodo}
            faltaComprobante={faltaComprobante}
            alVerComprobante={() => void verComprobante()}
          />
        )}
        {!nadaQueCobrar && metodo === 'BREB' && !faltaComprobante && (
          <CampoReferencia valor={referencia} alCambiar={setReferencia} />
        )}
        <Button
          size="lg"
          className="self-start"
          disabled={faltaComprobante || (metodo === 'BREB' && errorReferencia(referencia) !== null)}
          onClick={() => void pagar()}
        >
          {textoBotonCobro(pagos)}
        </Button>
        {aviso && (
          <p role="alert" className="text-destructive">
            {aviso}
          </p>
        )}
      </section>
    );
  }

  if (orden.estado === 'PAGADA') {
    return (
      <section className="flex flex-col gap-4 rounded-xl bg-card p-5">
        <h2 className="font-heading text-xl font-semibold">Entregar el vehículo</h2>
        {pagos && <p className="text-sm text-muted-foreground">{textoPagada(pagos)}</p>}
        {pagos && pagos.aFavor > 0 && (
          <DevolverSaldo
            ordenId={orden.id}
            aFavor={pagos.aFavor}
            alRegistrar={() => void recargarOrden()}
          />
        )}
        <p>El cliente firma que recibe su vehículo.</p>
        <Firma alCambiar={setFirma} />
        <Button size="lg" className="self-start" disabled={!firma} onClick={() => void entregar()}>
          Entregar vehículo
        </Button>
        {aviso && (
          <p role="alert" className="text-destructive">
            {aviso}
          </p>
        )}
      </section>
    );
  }

  if (orden.estado === 'CANCELADA') {
    if (!pagos) return aviso ? <p role="alert">{aviso}</p> : null;
    if (pagos.pagos.length === 0) return null;
    return (
      <section className="flex flex-col gap-4 rounded-xl bg-card p-5">
        <h2 className="font-heading text-xl font-semibold">Anticipo de la orden cancelada</h2>
        <DetallePagos resumen={pagos} />
        {pagos.aFavor > 0 && (
          <DevolverSaldo
            ordenId={orden.id}
            aFavor={pagos.aFavor}
            alRegistrar={() => void recargarOrden()}
          />
        )}
        {aviso && (
          <p role="alert" className="text-destructive">
            {aviso}
          </p>
        )}
      </section>
    );
  }

  return null;
}

/** Medio del saldo: transferencia (con comprobante), tarjeta o efectivo. */
function MedioDeCobro({
  orden,
  metodo,
  alCambiarMetodo,
  faltaComprobante,
  alVerComprobante,
}: {
  orden: ResumenOrden;
  metodo: (typeof MEDIOS_CIERRE)[number];
  alCambiarMetodo: (m: (typeof MEDIOS_CIERRE)[number]) => void;
  faltaComprobante: boolean;
  alVerComprobante: () => void;
}) {
  return (
    <>
      {orden.tieneComprobante ? (
        <Button variant="outline" className="self-start" onClick={alVerComprobante}>
          Ver comprobante del cliente
        </Button>
      ) : (
        <p className="text-sm text-muted-foreground">El cliente todavía no sube comprobante.</p>
      )}
      <p className="text-sm">
        Revisa en la app del banco que llegó el valor exacto antes de confirmar.
      </p>
      <div
        role="group"
        aria-label="Medio de pago"
        className="grid grid-cols-2 rounded-lg bg-muted p-1 sm:flex sm:self-start"
      >
        {MEDIOS_CIERRE.map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={metodo === m}
            onClick={() => alCambiarMetodo(m)}
            className={cn(
              'rounded-md px-3 py-2 text-sm',
              metodo === m && 'bg-card font-semibold shadow-sm',
            )}
          >
            {NOMBRE_METODO[m]}
          </button>
        ))}
      </div>
      {faltaComprobante && (
        <p className="text-sm font-medium">
          Para transferencia, el cliente primero sube el comprobante desde el enlace del vehículo o
          su cuenta. Si pagó con tarjeta o efectivo, cambia el medio de pago.
        </p>
      )}
    </>
  );
}
