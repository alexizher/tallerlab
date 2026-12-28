'use client';

import { ProcedenciaPieza } from '@/components/propuestas/procedencia-pieza';

import { ESTADOS_ORDEN, type VistaPublicaMoto, vistaPublicaMoto } from '@tallerlab/contracts';
import { useParams } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { LineaTiempo } from '@/components/linea-tiempo';
import { Placa } from '@/components/placa';
import { refrescarMientrasVisible } from '@/lib/refresco-visible';
import { ErrorApi, peticion } from '@/lib/api';
import { ESTADO } from '@/lib/estados-orden';
import { formatoPesos } from '@/lib/formato';
import { useTaller } from '@/lib/taller';
import { PagoEnlace } from './pago-enlace';
import { PropuestasEnlace } from './propuestas-enlace';
import { ReciboEnlace } from './recibo-enlace';

type Estado = (typeof ESTADOS_ORDEN)[number];
type Orden = VistaPublicaMoto['ordenes'][number];

const esEstado = (valor: string): valor is Estado =>
  (ESTADOS_ORDEN as readonly string[]).includes(valor);
const abierta = (o: Orden) => !['ENTREGADA', 'CANCELADA'].includes(o.estado);
const fecha = (iso: string) =>
  new Date(iso).toLocaleDateString('es-CO', { timeZone: 'America/Bogota', dateStyle: 'medium' });

/** Lo que ve el dueño por el enlace que le mandó el taller, sin cuenta ni correo. */
export function VistaMoto() {
  const { token } = useParams<{ token: string }>();
  const [vista, setVista] = useState<VistaPublicaMoto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const consultando = useRef(false);
  const taller = useTaller();

  useEffect(() => {
    if (taller) document.title = `Tu vehículo en ${taller.nombre}`;
  }, [taller]);

  useEffect(() => {
    if (consultando.current) return;
    consultando.current = true;
    const cargar = () =>
      peticion(`/publico/motos/${encodeURIComponent(token)}`, vistaPublicaMoto)
        .then(
          (v) => {
            setVista(v);
            setError(null);
          },
          (e: unknown) =>
            setError(
              e instanceof ErrorApi && e.status === 404
                ? 'Este enlace ya no funciona. Pídele uno nuevo al taller.'
                : 'No pudimos cargar tu vehículo. Intenta de nuevo en un momento.',
            ),
        )
        .finally(() => {
          consultando.current = false;
        });
    void cargar();
  }, [token, version]);

  useEffect(() => refrescarMientrasVisible(document, () => setVersion((v) => v + 1)), []);

  if (error && !vista) return <p role="alert">{error}</p>;
  if (!vista) return <p className="text-muted-foreground">Cargando…</p>;

  const actual = vista.ordenes.find(abierta);
  const anteriores = vista.ordenes.filter((o) => o !== actual);

  return (
    <article className="flex flex-col gap-8">
      <header className="flex flex-col gap-2">
        <Placa placa={vista.placa} size="lg" className="self-start text-4xl" />
        <p className="text-muted-foreground">
          {vista.marca} {vista.modelo} {vista.anio} · {vista.kmActual.toLocaleString('es-CO')} km
        </p>
        <p className="text-sm text-muted-foreground">
          Esta página se actualiza cada 15 segundos mientras esté visible.
        </p>
      </header>

      {actual ? (
        <>
          <PagoEnlace token={token} version={version} />
          <PropuestasEnlace
            token={token}
            version={version}
            alDecidir={() => setVersion((v) => v + 1)}
          />
          <OrdenActual orden={actual} />
        </>
      ) : (
        <p className="rounded-xl bg-card p-4">Tu vehículo no está en el taller en este momento.</p>
      )}

      {anteriores.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="font-heading text-xl font-semibold">Visitas anteriores</h2>
          <ul className="flex flex-col divide-y divide-border rounded-xl bg-card">
            {anteriores.map((o) => (
              <li key={o.numero} className="flex flex-col gap-1 p-4">
                <span className="flex justify-between gap-3 font-medium">
                  <span>Orden {o.numero}</span>
                  <span className="tabular-nums">{formatoPesos(o.total)}</span>
                </span>
                <span className="text-sm text-muted-foreground">{fecha(o.creadaEn)}</span>
                {o.lineas.length > 0 && (
                  <ul className="grid gap-1 text-sm">
                    {o.lineas.map((linea, i) => (
                      <li key={`${linea.descripcion}-${i}`}>
                        {linea.descripcion}
                        <ProcedenciaPieza pieza={linea} />
                      </li>
                    ))}
                  </ul>
                )}
                {o.estado === 'ENTREGADA' && (
                  <div className="pt-2">
                    <ReciboEnlace token={token} numero={o.numero} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {error && <p className="text-sm text-muted-foreground">{error}</p>}
    </article>
  );
}

function OrdenActual({ orden }: { readonly orden: Orden }) {
  const pasos = orden.historial
    .filter((p) => esEstado(p.estado))
    .map((p) => ({ de: null, a: p.estado as Estado, en: p.en }));
  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-3xl font-bold text-balance">
          {esEstado(orden.estado) ? ESTADO[orden.estado].cliente : orden.estado}
        </h1>
        <p className="text-muted-foreground">
          Orden {orden.numero} · actualizada el {fecha(orden.actualizadaEn)}
        </p>
      </div>
      {orden.lineas.length > 0 && (
        <div className="flex flex-col gap-2 rounded-xl bg-card p-4">
          <h2 className="font-heading text-lg font-semibold">Trabajos y repuestos</h2>
          <ul className="flex flex-col gap-1 text-sm">
            {orden.lineas.map((l, i) => (
              <li key={`${l.descripcion}-${i}`} className="flex justify-between gap-3">
                <span>
                  {l.cantidad !== 1 && `${l.cantidad} × `}
                  {l.descripcion}
                  <ProcedenciaPieza pieza={l} />
                </span>
                <span className="tabular-nums">{formatoPesos(l.cantidad * l.precioUnitario)}</span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between border-t pt-2 font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{formatoPesos(orden.total)}</span>
          </p>
        </div>
      )}
      {pasos.length > 0 && <LineaTiempo pasos={pasos} para="cliente" />}
    </section>
  );
}
