'use client';

import { ProcedenciaPieza } from '@/components/propuestas/procedencia-pieza';

import {
  type AccionOrden,
  reciboOrden,
  type ResumenOrden,
  resumenOrden,
} from '@tallerlab/contracts';
import { LineaTiempo } from '@/components/linea-tiempo';
import { FotosInstalacionOrden } from '@/components/instalacion/fotos-instalacion';
import { PropuestasOrden } from '@/components/propuestas/propuestas-orden';
import { FichaDeLaMoto } from '@/components/fichas/ficha-de-la-moto';
import { ProponerRepuesto } from '@/components/propuestas/proponer-repuesto';
import { RegresoServicios } from './regreso-servicios';
import { RegresosPendientes } from './regresos-pendientes';
import { VidaRepuestos } from './vida-repuestos';
import { CierreTaller } from '@/components/pago/cierre-taller';
import { Button } from '@/components/ui/button';
import { ACCION, ESTADO } from '@/lib/estados-orden';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { Placa } from '@/components/placa';
import { ReciboDeOrden } from '@/components/recibo/recibo-de-orden';
import { formatoPesos } from '@/lib/formato';
import { useArchivo } from '@/lib/use-archivo';
import { useCola } from '@/lib/cola';
import { useSesion } from '@/lib/sesion';
import { nivelAlLlegar } from '@/lib/vehiculos';
import { FechaSugerida } from './entrega-sugerida';
import { ComisionesOrden } from './comisiones-orden';
import { AsignarMecanico } from './asignar-mecanico';
import { RegistrarFallaConocida } from './falla-conocida';

/** La API puede tardar en arrancar; cortar antes muestra un error falso. */
const LIMITE_CAMBIO_ESTADO_MS = 60_000;

export function DetalleOrden() {
  const { id } = useParams<{ id: string }>();
  const { api } = useSesion();
  const [orden, setOrden] = useState<ResumenOrden | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [moviendo, setMoviendo] = useState<AccionOrden | null>(null);
  const [versionPropuestas, setVersionPropuestas] = useState(0);
  const { estado: sesion } = useSesion();
  const { pendientes, enviadas, enviarOEncolar } = useCola();
  const esMostrador =
    sesion.tipo === 'activa' &&
    (sesion.sesion.usuario.rol === 'ADMIN' || sesion.sesion.usuario.rol === 'RECEPCION');
  const esAdmin = sesion.tipo === 'activa' && sesion.sesion.usuario.rol === 'ADMIN';
  const diagnostica =
    sesion.tipo === 'activa' &&
    (sesion.sesion.usuario.rol === 'ADMIN' || sesion.sesion.usuario.rol === 'MECANICO');
  const firma = useArchivo(orden ? `/ordenes/${orden.id}/firma` : null);
  const cargarRecibo = useCallback(() => api(`/ordenes/${id}/recibo`, reciboOrden), [api, id]);

  useEffect(() => {
    api(`/ordenes/${id}`, resumenOrden).then(setOrden, () => setError('No se encontró la orden.'));
  }, [api, id, versionPropuestas, enviadas]);

  const rutaTransiciones = `/ordenes/${id}/transiciones`;
  // Con un cambio en cola, la versión que se ve ya no es la última: no se mueve otra vez.
  const transicionEnCola = pendientes.some((p) => p.ruta === rutaTransiciones && !p.error);

  async function mover(accion: AccionOrden) {
    if (!orden || moviendo) return;
    setMoviendo(accion);
    setAviso(null);
    try {
      const resultado = await enviarOEncolar(
        `Orden ${orden.numero}: ${ACCION[accion]}`,
        rutaTransiciones,
        resumenOrden,
        {
          metodo: 'POST',
          cuerpo: { accion, version: orden.version },
          limiteMs: LIMITE_CAMBIO_ESTADO_MS,
        },
      );
      if (!resultado.encolada) setOrden(resultado.datos);
    } catch (e) {
      setAviso(e instanceof Error ? e.message : 'No se pudo cambiar el estado');
      api(`/ordenes/${orden.id}`, resumenOrden).then(setOrden, () => undefined);
    } finally {
      setMoviendo(null);
    }
  }

  if (error) return <p role="alert">{error}</p>;
  if (!orden) return <p className="text-muted-foreground">Cargando…</p>;

  return (
    <article className="flex max-w-3xl flex-col gap-8">
      <header className="flex flex-wrap items-center gap-4">
        <Placa placa={orden.placa} size="lg" className="text-5xl" />
        <div>
          <h1 className="font-heading text-3xl font-bold">Orden {orden.numero}</h1>
          <p className="font-medium">
            {ESTADO[orden.estado].taller}
            {orden.mecanico && (
              <span className="font-normal text-muted-foreground">, con {orden.mecanico}</span>
            )}
          </p>
          <p className="text-muted-foreground">
            Recibida con {orden.kmIngreso.toLocaleString('es-CO')} km y {nivelAlLlegar(orden)}
          </p>
          {esMostrador && <FechaSugerida ordenId={orden.id} version={orden.version} />}
        </div>
      </header>

      {orden.fallaReportada && (
        <section className="rounded-xl border-l-4 border-estado-alerta bg-card p-4">
          <h2 className="font-heading text-lg font-semibold">Falla que reporta el cliente</h2>
          <p className="mt-1">{orden.fallaReportada}</p>
        </section>
      )}

      {orden.estado !== 'ENTREGADA' && orden.estado !== 'CANCELADA' && (
        <RegresosPendientes motoId={orden.motoId} conBoton />
      )}

      {esAdmin && orden.estado !== 'ENTREGADA' && orden.estado !== 'CANCELADA' && (
        <AsignarMecanico orden={orden} alCambiar={setOrden} />
      )}

      {transicionEnCola && (
        <p role="status" className="font-medium">
          Cambio de estado guardado sin conexión. Se envía cuando vuelva la red.
        </p>
      )}
      {orden.acciones.length > 0 && !transicionEnCola && (
        <section aria-label="Cambiar estado" className="flex flex-wrap gap-2">
          {orden.acciones.map((accion) => (
            <Button
              key={accion}
              size="lg"
              variant={
                accion === 'CANCELAR' || accion === 'DEVOLVER_A_REPARACION' ? 'outline' : 'default'
              }
              disabled={moviendo !== null}
              onClick={() => void mover(accion)}
            >
              {moviendo === accion ? 'Guardando…' : ACCION[accion]}
            </Button>
          ))}
        </section>
      )}
      {aviso && (
        <p role="alert" className="text-destructive">
          {aviso}
        </p>
      )}
      {diagnostica && <VidaRepuestos orden={orden} alCambiar={setOrden} />}
      {diagnostica && <RegresoServicios orden={orden} alCambiar={setOrden} />}
      {esMostrador && <CierreTaller orden={orden} alCambiar={setOrden} />}

      <FichaDeLaMoto
        ordenId={orden.id}
        motoId={orden.motoId}
        km={orden.kmIngreso}
        textoOrden={[
          orden.fallaReportada ?? '',
          ...orden.lineas.map((l) => l.descripcion),
          ...orden.checklist.map((c) => c.nota ?? ''),
        ].join(' ')}
      />

      <PropuestasOrden
        ordenId={orden.id}
        modo="taller"
        cerrada={['PAGADA', 'ENTREGADA', 'CANCELADA'].includes(orden.estado)}
        version={versionPropuestas}
        alDecidir={() => setVersionPropuestas((v) => v + 1)}
      />
      {orden.puedeProponer && (
        <ProponerRepuesto
          ordenId={orden.id}
          motoId={orden.motoId}
          km={orden.kmIngreso}
          version={orden.version}
          alProponer={() => setVersionPropuestas((v) => v + 1)}
        />
      )}

      <FotosInstalacionOrden
        ordenId={orden.id}
        version={orden.version + versionPropuestas}
        editable={diagnostica && !['ENTREGADA', 'CANCELADA'].includes(orden.estado)}
      />

      {diagnostica && orden.estado !== 'RECIBIDA' && orden.estado !== 'CANCELADA' && (
        <RegistrarFallaConocida ordenId={orden.id} motoId={orden.motoId} />
      )}

      <section className="flex flex-col gap-2">
        <h2 className="font-heading text-xl font-semibold">Historial</h2>
        <LineaTiempo pasos={orden.historial} para="taller" />
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-heading text-xl font-semibold">Trabajo</h2>
        <table className="w-full">
          <tbody className="divide-y divide-border">
            {orden.lineas.length === 0 && (
              <tr>
                <td colSpan={2} className="py-2 text-muted-foreground">
                  Sin cotizar todavía. El mecánico propone repuestos y mano de obra tras el
                  diagnóstico.
                </td>
              </tr>
            )}
            {orden.lineas.map((l, i) => (
              <tr key={i}>
                <td className="py-2">
                  {l.descripcion}
                  <ProcedenciaPieza pieza={l} />
                  {l.cantidad !== 1 && (
                    <span className="text-muted-foreground"> x {l.cantidad}</span>
                  )}
                </td>
                <td className="py-2 text-right tabular-nums">
                  {formatoPesos(l.cantidad * l.precioUnitario)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td className="pt-3 font-semibold">Total</td>
              <td className="pt-3 text-right font-heading text-2xl font-bold tabular-nums">
                {formatoPesos(orden.total)}
              </td>
            </tr>
          </tfoot>
        </table>
      </section>

      {esMostrador && (
        <ComisionesOrden
          key={`${orden.id}:${orden.version}:${versionPropuestas}`}
          ordenId={orden.id}
        />
      )}

      <section className="flex flex-col gap-3">
        <h2 className="font-heading text-xl font-semibold">Estado al recibir</h2>
        <ul className="grid items-start gap-3 sm:grid-cols-2">
          {orden.checklist.map((p, i) => (
            <PuntoRecibido key={p.item} ordenId={orden.id} indice={i} punto={p} />
          ))}
        </ul>
      </section>

      {orden.estado === 'ENTREGADA' && (
        <section className="flex flex-col gap-2">
          <h2 className="font-heading text-xl font-semibold">Recibo</h2>
          <ReciboDeOrden abierto cargar={cargarRecibo} />
        </section>
      )}

      {firma && (
        <section className="flex flex-col gap-2">
          <h2 className="font-heading text-xl font-semibold">Firma del cliente</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={firma}
            alt="Firma del cliente al entregar el vehículo"
            className="h-32 w-auto self-start rounded-lg bg-white p-2"
          />
        </section>
      )}
    </article>
  );
}

function PuntoRecibido({
  ordenId,
  indice,
  punto,
}: {
  ordenId: string;
  indice: number;
  punto: ResumenOrden['checklist'][number];
}) {
  const foto = useArchivo(punto.tieneFoto ? `/ordenes/${ordenId}/checklist/${indice}/foto` : null);
  return (
    <li className="flex flex-col gap-2 rounded-lg bg-card p-3">
      <p className="flex justify-between gap-2">
        <span className="font-medium">{punto.item}</span>
        <span
          className={
            punto.estado === 'DANO' ? 'font-medium text-estado-alerta' : 'text-muted-foreground'
          }
        >
          {punto.estado === 'DANO' ? 'Daño' : punto.estado === 'BIEN' ? 'Bien' : 'No aplica'}
        </span>
      </p>
      {punto.nota && <p className="text-sm">{punto.nota}</p>}
      {foto && (
        // eslint-disable-next-line @next/next/no-img-element -- imagen protegida (blob local)
        <img
          src={foto}
          alt={`Foto de ${punto.item}`}
          className="aspect-video w-full rounded-md object-cover"
        />
      )}
    </li>
  );
}
