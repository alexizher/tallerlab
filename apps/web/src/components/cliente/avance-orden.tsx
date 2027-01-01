'use client';

import { ProcedenciaPieza } from '@/components/propuestas/procedencia-pieza';

import { reciboOrden, type ResumenOrden, resumenOrden } from '@tallerlab/contracts';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { FotosInstalacionOrden } from '@/components/instalacion/fotos-instalacion';
import { LineaTiempo } from '@/components/linea-tiempo';
import { PagoCliente } from '@/components/pago/pago-cliente';
import { PropuestasOrden } from '@/components/propuestas/propuestas-orden';
import { Placa } from '@/components/placa';
import { ReciboDeOrden } from '@/components/recibo/recibo-de-orden';
import { EncuestaEntrega } from './encuesta-entrega';
import { ESTADO } from '@/lib/estados-orden';
import { formatoPesos } from '@/lib/formato';
import { refrescarMientrasVisible } from '@/lib/refresco-visible';
import { useSesion } from '@/lib/sesion';

/** El navegador busca #recibo antes de que cargue la orden: aquí se baja cuando ya existe. */
function irAlRecibo(seccion: HTMLElement | null): void {
  if (window.location.hash === '#recibo') seccion?.scrollIntoView();
}

export function AvanceOrden() {
  const { id } = useParams<{ id: string }>();
  const { api } = useSesion();
  const [orden, setOrden] = useState<ResumenOrden | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recarga, setRecarga] = useState(0);
  const cargarRecibo = useCallback(() => api(`/ordenes/${id}/recibo`, reciboOrden), [api, id]);

  useEffect(() => {
    let vigente = true;
    void api(`/ordenes/${id}`, resumenOrden).then(
      (nueva) => {
        if (vigente) {
          setOrden(nueva);
          setError(null);
        }
      },
      () => {
        if (vigente) setError('No encontramos esta orden.');
      },
    );
    return () => {
      vigente = false;
    };
  }, [api, id, recarga]);

  useEffect(() => refrescarMientrasVisible(document, () => setRecarga((r) => r + 1)), []);

  if (error && !orden) return <p role="alert">{error}</p>;
  if (!orden) return <p className="text-muted-foreground">Cargando…</p>;

  return (
    <article className="flex flex-col gap-8">
      <Link href="/mi-moto" className="text-sm text-primary underline">
        Volver a mis vehículos
      </Link>
      <header className="flex flex-col gap-3">
        <Placa placa={orden.placa} size="lg" className="self-start text-4xl" />
        <h1 className="font-heading text-3xl font-bold text-balance">
          {ESTADO[orden.estado].cliente}
        </h1>
        <p className="text-muted-foreground">Orden {orden.numero}</p>
      </header>
      {orden.estado === 'LISTA_PARA_ENTREGA' && (
        <PagoCliente orden={orden} alCambiar={() => setRecarga((r) => r + 1)} />
      )}
      {orden.estado === 'ENTREGADA' && <EncuestaEntrega orden={orden} alResponder={setOrden} />}
      {orden.estado === 'PAGADA' && (
        <p className="rounded-xl bg-accent p-4 font-medium text-accent-foreground">
          Recibimos tu pago. Ya puedes recoger tu vehículo.
        </p>
      )}
      <PropuestasOrden
        ordenId={orden.id}
        modo="cliente"
        cerrada={['PAGADA', 'ENTREGADA', 'CANCELADA'].includes(orden.estado)}
        version={recarga}
        alDecidir={() => setRecarga((r) => r + 1)}
      />
      <FotosInstalacionOrden ordenId={orden.id} version={recarga} />
      {error && <p role="alert">{error}</p>}
      <section className="flex flex-col gap-2">
        <h2 className="font-heading text-xl font-semibold">Avance</h2>
        <LineaTiempo pasos={orden.historial} para="cliente" />
      </section>
      {orden.estado === 'ENTREGADA' && (
        <section id="recibo" ref={irAlRecibo} className="flex scroll-mt-4 flex-col gap-2">
          <h2 className="font-heading text-xl font-semibold">Recibo</h2>
          <ReciboDeOrden abierto cargar={cargarRecibo} />
        </section>
      )}
      <section className="flex flex-col gap-2">
        <h2 className="font-heading text-xl font-semibold">Lo que incluye</h2>
        <ul className="divide-y divide-border">
          {orden.lineas.map((l, i) => (
            <li key={i} className="flex justify-between gap-3 py-2">
              <span>
                {l.descripcion}
                <ProcedenciaPieza pieza={l} />
              </span>
              <span className="tabular-nums">{formatoPesos(l.cantidad * l.precioUnitario)}</span>
            </li>
          ))}
        </ul>
        <p className="flex justify-between pt-2 font-semibold">
          <span>Total hasta ahora</span>
          <span className="font-heading text-2xl tabular-nums">{formatoPesos(orden.total)}</span>
        </p>
      </section>
    </article>
  );
}
