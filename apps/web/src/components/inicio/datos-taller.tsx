'use client';

import { type PaqueteServicio, paqueteServicio, type VitrinaTaller } from '@tallerlab/contracts';
import { Clock, MapPin, MessageCircle } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { buttonVariants } from '@/components/ui/button';
import { peticion } from '@/lib/api';
import { formatoPesos, textoDuracion } from '@/lib/formato';
import { useTaller } from '@/lib/taller';

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
/** La API puede tardar en arrancar: los servicios no esperan más que esto. */
const LIMITE_MS = 60_000;
/** La portada muestra unos pocos; la lista completa está al reservar. */
const SERVICIOS_EN_PORTADA = 6;

/** Servicios, horario y contacto del taller; llegan de la API sin sesión. */
export function DatosTaller() {
  const taller = useTaller();
  const [paquetes, setPaquetes] = useState<readonly PaqueteServicio[]>([]);

  useEffect(() => {
    peticion('/paquetes/publicos', z.array(paqueteServicio), { limiteMs: LIMITE_MS }).then(
      setPaquetes,
      () => undefined,
    );
  }, []);

  return (
    <>
      {paquetes.length > 0 && (
        <Servicios paquetes={paquetes} recibeReservas={taller?.recibeReservas ?? true} />
      )}
      {taller && (taller.direccion || taller.whatsapp || taller.horario) && (
        <Visitanos taller={taller} />
      )}
    </>
  );
}

function Servicios({
  paquetes,
  recibeReservas,
}: {
  readonly paquetes: readonly PaqueteServicio[];
  readonly recibeReservas: boolean;
}) {
  return (
    <section aria-labelledby="servicios" className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="servicios" className="font-heading text-3xl font-bold md:text-4xl">
          Servicios
        </h2>
        <p className="text-sm text-muted-foreground">Precio de mano de obra; repuestos aparte.</p>
      </div>
      <ul className="grid gap-px overflow-hidden rounded-xl bg-border sm:grid-cols-2">
        {paquetes.slice(0, SERVICIOS_EN_PORTADA).map((p) => (
          <li key={p.id} className="flex flex-col gap-2 bg-card p-5">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="font-heading text-xl font-semibold">{p.nombre}</h3>
              <span className="font-heading text-lg font-bold tabular-nums">
                {p.precioManoObra === 0 ? 'Gratis' : formatoPesos(p.precioManoObra)}
              </span>
            </div>
            {p.descripcion && <p className="text-sm text-muted-foreground">{p.descripcion}</p>}
            <p className="text-sm text-muted-foreground">
              Unos {textoDuracion(p.minutosEstimados)}
              {p.kilometraje ? ` · cada ${p.kilometraje.toLocaleString('es-CO')} km` : ''}
            </p>
          </li>
        ))}
      </ul>
      <Link href="/reservar" className={buttonVariants({ size: 'lg', className: 'self-start' })}>
        {!recibeReservas
          ? 'Pedir turno'
          : paquetes.length > SERVICIOS_EN_PORTADA
            ? `Ver los ${paquetes.length} servicios y reservar`
            : 'Reservar un servicio'}
      </Link>
    </section>
  );
}

function Visitanos({ taller }: { readonly taller: VitrinaTaller }) {
  const mapa = taller.direccion
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(taller.direccion)}`
    : null;
  return (
    <section
      aria-labelledby="visitanos"
      className="grid gap-8 rounded-2xl bg-grafito p-6 text-white md:grid-cols-2 md:p-10"
    >
      <div className="flex flex-col gap-5">
        <h2 id="visitanos" className="font-heading text-3xl font-bold md:text-4xl">
          Visítanos
        </h2>
        {taller.direccion && mapa && (
          <a
            href={mapa}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-start gap-3 underline-offset-4 hover:underline"
          >
            <MapPin aria-hidden className="mt-0.5 size-5 shrink-0 text-placa" />
            <span>{taller.direccion}</span>
          </a>
        )}
        {taller.whatsapp && (
          <a
            href={`https://wa.me/57${taller.whatsapp}?text=${encodeURIComponent('Hola, quiero información sobre mi vehículo')}`}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonVariants({ size: 'lg', className: 'self-start gap-2' })}
          >
            <MessageCircle aria-hidden className="size-5" />
            Escribir por WhatsApp
          </a>
        )}
      </div>
      {taller.horario && (
        <div className="flex flex-col gap-3">
          <h3 className="flex items-center gap-2 font-heading text-xl font-semibold">
            <Clock aria-hidden className="size-5 text-placa" /> Horario
          </h3>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1.5 text-sm">
            {[...taller.horario.slice(1), taller.horario[0]!].map((d) => (
              <div key={d.dia} className="contents">
                <dt className="text-white/70">{DIAS[d.dia]}</dt>
                <dd className="tabular-nums">
                  {'cerrado' in d ? 'Cerrado' : `${d.abre} a ${d.cierra}`}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}
