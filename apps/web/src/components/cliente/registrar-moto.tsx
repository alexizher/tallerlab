'use client';

import { type Moto, moto } from '@tallerlab/contracts';
import { useState } from 'react';
import { Campo } from '@/components/configuracion/campo';
import { CamposMantenimiento, datosMantenimiento } from '@/components/moto/campos-mantenimiento';
import { CamposVehiculo } from '@/components/moto/campos-vehiculo';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';
import { datosMotor } from '@/lib/vehiculos';

export function RegistrarMoto({
  alRegistrar,
  primera,
  corto = false,
}: {
  alRegistrar: (moto: Moto) => void;
  primera: boolean;
  /** Al reservar: solo lo básico, sin año obligatorio ni datos de mantenimiento. */
  corto?: boolean;
}) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(primera);
  const [error, setError] = useState<string | null>(null);

  async function registrar(formulario: FormData) {
    try {
      const registrada = await api('/motos', moto, {
        metodo: 'POST',
        cuerpo: {
          placa: formulario.get('placa'),
          marca: formulario.get('marca'),
          modelo: formulario.get('modelo'),
          anio: formulario.get('anio') ? Number(formulario.get('anio')) : null,
          ...datosMotor(formulario),
          kmActual: Number(formulario.get('km')),
          ...datosMantenimiento(formulario),
        },
      });
      setError(null);
      setAbierto(false);
      alRegistrar(registrada);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar');
    }
  }

  if (!abierto) {
    return (
      <Button variant="outline" className="self-start" onClick={() => setAbierto(true)}>
        Registrar otro vehículo
      </Button>
    );
  }

  return (
    <form
      action={registrar}
      className="grid gap-4 rounded-xl bg-card p-5 text-card-foreground sm:grid-cols-2"
    >
      <h2 className="font-heading text-xl font-semibold text-foreground sm:col-span-2">
        {corto ? 'Tu vehículo' : 'Registrar vehículo'}
      </h2>
      <CamposVehiculo anioOpcional={corto} />
      <Campo
        etiqueta={corto ? 'Kilometraje aproximado' : 'Kilometraje actual'}
        name="km"
        type="number"
        min={0}
        required
      />
      {!corto && <CamposMantenimiento />}
      {error && (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {error}
        </p>
      )}
      <Button type="submit" className="self-start">
        {corto ? 'Guardar y reservar' : 'Guardar vehículo'}
      </Button>
    </form>
  );
}
