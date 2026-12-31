'use client';

import {
  bahia,
  type Bahia,
  type ConfiguracionTaller,
  configuracionTaller,
  type PaqueteServicio,
  paqueteServicio,
} from '@tallerlab/contracts';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { useSesion } from '@/lib/sesion';
import { cn } from '@/lib/utils';
import { Bahias } from './bahias';
import { DatosPago } from './datos-pago';
import { HorarioTaller } from './horario';
import { Paquetes } from './paquetes';
import { Personal } from './personal';
import { MarcaTaller } from './marca';
import { UbicacionTaller } from './ubicacion';
import { VehiculosTaller } from './vehiculos';
import { EditorPlantillasCorreo } from './plantillas-correo';

interface Datos {
  readonly configuracion: ConfiguracionTaller;
  readonly bahias: readonly Bahia[];
  readonly paquetes: readonly PaqueteServicio[];
}

export type SeccionConfiguracion =
  | 'vehiculos'
  | 'pagos'
  | 'horario'
  | 'bahias'
  | 'paquetes'
  | 'personal'
  | 'marca'
  | 'correo'
  | 'ubicacion';

export const SECCIONES: readonly {
  readonly id: SeccionConfiguracion;
  readonly nombre: string;
  readonly corto: string;
  readonly resumen: string;
  /** El mecánico maneja su agenda y sus planes; el resto es de la administración. */
  readonly delMecanico?: boolean;
}[] = [
  {
    id: 'marca',
    nombre: 'Logo y colores',
    corto: 'Marca',
    resumen: 'Personaliza la identidad que ven tus clientes y tu equipo.',
  },
  {
    id: 'vehiculos',
    nombre: 'Vehículos',
    corto: 'Vehículos',
    resumen: 'Si el taller recibe motos, carros o ambos.',
  },
  {
    id: 'correo',
    nombre: 'Plantillas de correo',
    corto: 'Correos',
    resumen: 'Edita y previsualiza los correos que reciben tus clientes.',
  },
  {
    id: 'paquetes',
    nombre: 'Paquetes de servicio',
    corto: 'Paquetes',
    resumen: 'Lo que el cliente reserva: precios, duración y revisiones MXT por kilometraje.',
    delMecanico: true,
  },
  {
    id: 'horario',
    nombre: 'Horario',
    corto: 'Horario',
    resumen: 'Días y horas en que el taller recibe vehículos y largo de cada cupo.',
    delMecanico: true,
  },
  {
    id: 'bahias',
    nombre: 'Bahías',
    corto: 'Bahías',
    resumen: 'Puestos de trabajo. Cada bahía activa es un cupo más por hora.',
  },
  {
    id: 'personal',
    nombre: 'Personal',
    corto: 'Personal',
    resumen: 'Mecánicos y recepción: quién entra al taller y con qué rol.',
  },
  {
    id: 'ubicacion',
    nombre: 'Ubicación',
    corto: 'Ubicación',
    resumen: 'Aparece en la búsqueda de talleres cercanos del bot de Telegram.',
  },
  {
    id: 'pagos',
    nombre: 'Datos de pago',
    corto: 'Pagos',
    resumen: 'QR de Bre-B y datos que ve el cliente al pagar.',
  },
];

function useSecciones() {
  const { estado } = useSesion();
  const rol = estado.tipo === 'activa' ? estado.sesion.usuario.rol : null;
  if (rol === 'ADMIN') return SECCIONES;
  if (rol === 'MECANICO') return SECCIONES.filter((s) => s.delMecanico);
  return [];
}

function Pestanas({ actual }: { readonly actual: SeccionConfiguracion }) {
  const secciones = useSecciones();
  const barra = useRef<HTMLElement>(null);

  // En celular no caben todas: la activa se centra para que se vea dónde está la persona.
  useEffect(() => {
    const nav = barra.current;
    const activa = nav?.querySelector<HTMLElement>('[aria-current=page]');
    if (!nav || !activa) return;
    const centro = activa.getBoundingClientRect().left - nav.getBoundingClientRect().left;
    nav.scrollLeft += centro - (nav.clientWidth - activa.offsetWidth) / 2;
  }, [actual]);

  return (
    <nav ref={barra} aria-label="Secciones de configuración" className="-mx-1 overflow-x-auto">
      <ul className="flex gap-1 border-b border-border px-1">
        {secciones.map((s) => (
          <li key={s.id}>
            <Link
              href={`/taller/configuracion/${s.id}`}
              aria-current={s.id === actual ? 'page' : undefined}
              className={cn(
                'flex min-h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm md:min-h-0 md:py-2',
                s.id === actual
                  ? 'border-primary font-medium text-foreground'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {s.corto}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Portada de Configuración: una tarjeta por sección. */
export function InicioConfiguracion() {
  const secciones = useSecciones();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-heading text-3xl font-bold">Configuración</h1>
      <ul className="grid max-w-3xl gap-4 sm:grid-cols-2">
        {secciones.map((s) => (
          <li key={s.id}>
            <Link
              href={`/taller/configuracion/${s.id}`}
              className="flex h-full flex-col gap-1 rounded-lg border border-border bg-card p-5 transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span className="font-heading text-xl font-semibold">{s.nombre}</span>
              <span className="text-sm text-muted-foreground">{s.resumen}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PanelConfiguracion({ seccion }: { readonly seccion: SeccionConfiguracion }) {
  const { api } = useSesion();
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const permitida = useSecciones().some((s) => s.id === seccion);

  useEffect(() => {
    if (!permitida || seccion === 'correo') return;
    Promise.all([
      api('/configuracion', configuracionTaller),
      api('/bahias', z.array(bahia)),
      api('/paquetes', z.array(paqueteServicio)),
    ])
      .then(([configuracion, bahias, paquetes]) => setDatos({ configuracion, bahias, paquetes }))
      .catch(() => setError('No se pudo cargar la configuración. Recarga la página.'));
  }, [api, permitida, seccion]);

  if (!permitida)
    return <p>Solo la administración puede cambiar esta parte de la configuración.</p>;
  if (error) return <p role="alert">{error}</p>;
  if (!datos && seccion !== 'correo') return <p className="text-muted-foreground">Cargando…</p>;

  const alCambiar = (configuracion: ConfiguracionTaller) =>
    setDatos((actual) => actual && { ...actual, configuracion });

  return (
    <div className="flex flex-col gap-6">
      <p className="font-heading text-sm text-muted-foreground">
        <Link
          href="/taller/configuracion"
          className="inline-flex min-h-11 items-center hover:underline md:min-h-0"
        >
          Configuración
        </Link>
      </p>
      <Pestanas actual={seccion} />
      {seccion === 'correo' && <EditorPlantillasCorreo />}
      {seccion === 'pagos' && datos && (
        <DatosPago configuracion={datos.configuracion} alCambiar={alCambiar} />
      )}
      {seccion === 'horario' && datos && (
        <HorarioTaller configuracion={datos.configuracion} alCambiar={alCambiar} />
      )}
      {seccion === 'bahias' && datos && <Bahias iniciales={datos.bahias} />}
      {seccion === 'paquetes' && datos && <Paquetes iniciales={datos.paquetes} />}
      {seccion === 'personal' && <Personal />}
      {seccion === 'vehiculos' && datos && (
        <VehiculosTaller configuracion={datos.configuracion} alCambiar={alCambiar} />
      )}
      {seccion === 'ubicacion' && datos && (
        <UbicacionTaller configuracion={datos.configuracion} alCambiar={alCambiar} />
      )}
      {seccion === 'marca' && datos && (
        <MarcaTaller configuracion={datos.configuracion} alCambiar={alCambiar} />
      )}
    </div>
  );
}
