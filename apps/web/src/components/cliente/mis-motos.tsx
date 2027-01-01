'use client';

import {
  type Moto,
  moto,
  type OrdenEnTablero,
  ordenEnTablero,
  type Reserva,
  reserva,
} from '@tallerlab/contracts';
import { ESTADO } from '@/lib/estados-orden';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Placa } from '@/components/placa';
import { Button, buttonVariants } from '@/components/ui/button';
import { formatoDia, formatoHora, fechaDe, hoyColombia, sumarDias } from '@/lib/fechas';
import { useSesion } from '@/lib/sesion';
import { Avisos } from './avisos';
import { DatosMantenimiento } from './datos-mantenimiento';
import { RegistrarMoto } from './registrar-moto';

export function MisMotos() {
  const { api, salir } = useSesion();
  const [motos, setMotos] = useState<readonly Moto[] | null>(null);
  const [reservas, setReservas] = useState<readonly Reserva[]>([]);
  const [ordenes, setOrdenes] = useState<readonly OrdenEnTablero[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [version, setVersion] = useState(0);
  const cargar = () => setVersion((v) => v + 1);

  useEffect(() => {
    const hoy = hoyColombia();
    Promise.all([
      api('/motos', z.array(moto)),
      api(`/reservas?desde=${hoy}&hasta=${sumarDias(hoy, 60)}`, z.array(reserva)),
      api('/ordenes', z.array(ordenEnTablero)),
    ])
      .then(([m, r, o]) => {
        setMotos(m);
        setOrdenes(o);
        setReservas(r.filter((x) => x.estado === 'ACTIVA'));
      })
      .catch(() => setError('No se pudieron cargar tus vehículos.'));
  }, [api, version]);

  useEffect(() => {
    const actualizar = (evento: MessageEvent<{ tipo?: string }>) => {
      if (evento.data?.tipo === 'actualizar-avisos') cargar();
    };
    navigator.serviceWorker?.addEventListener('message', actualizar);
    return () => navigator.serviceWorker?.removeEventListener('message', actualizar);
  }, []);

  async function cancelar(r: Reserva) {
    try {
      await api(`/reservas/${r.id}/cancelar`, z.null(), { metodo: 'POST' });
      cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cancelar');
    }
  }

  if (error) return <p role="alert">{error}</p>;
  if (!motos) return <p className="text-muted-foreground">Cargando…</p>;

  return (
    <div className="grid min-w-0 gap-8 lg:grid-cols-2">
      <div className="flex items-baseline justify-between lg:col-span-2">
        <h1 className="font-heading text-3xl font-bold">
          {motos.length === 1 ? 'Tu vehículo' : 'Tus vehículos'}
        </h1>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => void salir()}
            className="cursor-pointer text-sm text-muted-foreground underline"
          >
            Salir
          </button>
        </div>
      </div>
      {motos.length === 0 && (
        <p className="text-muted-foreground lg:col-span-2">
          Registra tu vehículo con la placa para reservar turnos y seguir cada mantenimiento.
        </p>
      )}
      {motos.map((m) => {
        const activa = reservas.find((r) => r.motoId === m.id);
        const enTaller = ordenes.find((o) => o.placa === m.placa);
        return (
          <article key={m.id} className="flex min-w-0 flex-col gap-4 rounded-xl bg-card p-5">
            <div className="flex items-center gap-4">
              <Placa placa={m.placa} size="lg" className="text-4xl" />
              <div>
                <p className="font-heading text-xl font-semibold">
                  {m.marca} {m.modelo}
                </p>
                <p className="text-sm text-muted-foreground">
                  {m.anio ? `${m.anio}, ` : ''}
                  {m.kmActual.toLocaleString('es-CO')} km
                </p>
              </div>
            </div>
            <DatosMantenimiento moto={m} alGuardar={cargar} />
            {enTaller ? (
              <Link
                href={`/mi-moto/orden/${enTaller.id}`}
                className="flex items-center justify-between gap-3 rounded-lg bg-accent p-3 text-accent-foreground"
              >
                <span>
                  <span className="block font-medium">{ESTADO[enTaller.estado].cliente}</span>
                  <span className="block text-sm">
                    Orden {enTaller.numero}, {enTaller.servicio}
                  </span>
                </span>
                <span className="text-sm font-medium underline">Ver avance</span>
              </Link>
            ) : activa ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-accent p-3 text-accent-foreground">
                <p>
                  <span className="block font-medium">{activa.paquete}</span>
                  <span className="block text-sm first-letter:uppercase">
                    {formatoDia(fechaDe(activa.inicio))}, {formatoHora(activa.inicio)}
                  </span>
                </p>
                <Button variant="outline" size="sm" onClick={() => void cancelar(activa)}>
                  Cancelar reserva
                </Button>
              </div>
            ) : (
              <Link
                href={`/reservar?moto=${m.id}`}
                className={buttonVariants({ size: 'lg', className: 'self-start' })}
              >
                Reservar turno
              </Link>
            )}
          </article>
        );
      })}
      {motos.length > 0 && (
        <div className="lg:col-span-2">
          <Avisos placa={motos[0]?.placa ?? null} />
        </div>
      )}
      <Link
        href="/mi-moto/perfil"
        className={buttonVariants({ variant: 'outline', className: 'lg:col-span-2' })}
      >
        Mi perfil, garantías y datos
      </Link>
      <div className="lg:col-span-2">
        <RegistrarMoto alRegistrar={cargar} primera={motos.length === 0} />
      </div>
    </div>
  );
}
