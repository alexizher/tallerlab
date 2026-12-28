'use client';

import {
  type Bahia,
  bahia,
  type ConfiguracionTaller,
  configuracionTaller,
  type FichaPanelPlataforma,
  fichaPanelPlataforma,
  type PaqueteServicio,
  paqueteServicio,
} from '@tallerlab/contracts';
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Bahias } from '@/components/configuracion/bahias';
import { DatosPago } from '@/components/configuracion/datos-pago';
import { HorarioTaller } from '@/components/configuracion/horario';
import { MarcaTaller } from '@/components/configuracion/marca';
import { Paquetes } from '@/components/configuracion/paquetes';
import { Personal } from '@/components/configuracion/personal';
import { VehiculosTaller } from '@/components/configuracion/vehiculos';
import { EditorPlantillasCorreo } from '@/components/configuracion/plantillas-correo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { peticion } from '@/lib/api';
import { useSesion } from '@/lib/sesion';
import { ProveedorSesionSoporte } from '@/lib/sesion-soporte';
import { RUTA, textoError } from './comun';

const SECCIONES = [
  ['marca', 'Marca'],
  ['vehiculos', 'Vehículos'],
  ['pagos', 'Pagos'],
  ['horario', 'Horario'],
  ['bahias', 'Bahías'],
  ['paquetes', 'Paquetes'],
  ['personal', 'Personal'],
  ['correo', 'Correos'],
] as const;
type Seccion = (typeof SECCIONES)[number][0];

/** La configuración del taller con sus mismas pantallas; cada cambio queda con su motivo. */
export function ConfiguracionSoporte({
  ficha,
  token,
  salir,
  alCambiar,
}: {
  readonly ficha: FichaPanelPlataforma;
  readonly token: string;
  readonly salir: () => void;
  readonly alCambiar: (ficha: FichaPanelPlataforma) => void;
}) {
  const [abierta, setAbierta] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const ruta = `${RUTA}/talleres/${ficha.taller.id}`;
  const recargar = useCallback(() => {
    peticion(ruta, fichaPanelPlataforma, { token }).then(
      (nueva) => {
        setAviso(null);
        alCambiar(nueva);
      },
      () => setAviso('El cambio quedó guardado. Vuelve a abrir la ficha para ver el historial.'),
    );
  }, [alCambiar, ruta, token]);

  return (
    <details
      className="rounded-lg border p-3"
      onToggle={(e) => {
        // Las secciones internas también emiten toggle: solo cuenta el de este panel.
        if (e.target === e.currentTarget && e.currentTarget.open) setAbierta(true);
      }}
    >
      <summary className="cursor-pointer font-medium">Configuración del taller</summary>
      {abierta && (
        <div className="mt-3 space-y-4">
          <label className="block space-y-1 text-sm">
            <span>Motivo de los cambios de configuración</span>
            <Input
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              maxLength={500}
              placeholder="Por ejemplo: el taller pidió corregir su dirección"
            />
          </label>
          <ProveedorSesionSoporte
            ruta={ruta}
            token={token}
            motivo={motivo}
            alVencer={salir}
            alGuardar={recargar}
          >
            <Secciones />
          </ProveedorSesionSoporte>
          {aviso && (
            <p role="status" className="text-sm">
              {aviso}
            </p>
          )}
        </div>
      )}
    </details>
  );
}

function Secciones() {
  const { api } = useSesion();
  const [seccion, setSeccion] = useState<Seccion>('marca');
  const [configuracion, setConfiguracion] = useState<ConfiguracionTaller | null>(null);
  const [bahias, setBahias] = useState<readonly Bahia[] | null>(null);
  const [paquetes, setPaquetes] = useState<readonly PaqueteServicio[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    Promise.all([
      api('/configuracion', configuracionTaller),
      api('/bahias', z.array(bahia)),
      api('/paquetes', z.array(paqueteServicio)),
    ]).then(
      ([datos, lista, servicios]) => {
        if (!vigente) return;
        setConfiguracion(datos);
        setBahias(lista);
        setPaquetes(servicios);
      },
      (fallo: unknown) => {
        if (vigente) setError(textoError(fallo));
      },
    );
    return () => {
      vigente = false;
    };
  }, [api]);

  if (error)
    return (
      <p role="alert" className="text-sm text-destructive">
        {error}
      </p>
    );
  if (!configuracion || !bahias || !paquetes) return <p role="status">Cargando configuración…</p>;
  return (
    <div className="space-y-5">
      <div role="group" aria-label="Secciones de configuración" className="flex flex-wrap gap-2">
        {SECCIONES.map(([id, nombre]) => (
          <Button
            key={id}
            type="button"
            variant={id === seccion ? 'default' : 'outline'}
            aria-pressed={id === seccion}
            onClick={() => setSeccion(id)}
          >
            {nombre}
          </Button>
        ))}
      </div>
      {seccion === 'marca' && (
        <MarcaTaller configuracion={configuracion} alCambiar={setConfiguracion} />
      )}
      {seccion === 'vehiculos' && (
        <VehiculosTaller configuracion={configuracion} alCambiar={setConfiguracion} />
      )}
      {seccion === 'pagos' && (
        <DatosPago configuracion={configuracion} alCambiar={setConfiguracion} />
      )}
      {seccion === 'horario' && (
        <HorarioTaller configuracion={configuracion} alCambiar={setConfiguracion} />
      )}
      {/* Montadas siempre: guardan su propia lista y la perderían al cambiar de sección. */}
      <div hidden={seccion !== 'bahias'}>
        <Bahias iniciales={bahias} />
      </div>
      <div hidden={seccion !== 'paquetes'}>
        <Paquetes iniciales={paquetes} />
      </div>
      {seccion === 'personal' && <Personal />}
      {seccion === 'correo' && <EditorPlantillasCorreo />}
    </div>
  );
}
