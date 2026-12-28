'use client';

import {
  clienteEnTaller,
  moto as esquemaMoto,
  type MotoEncontrada,
  perfilCliente,
} from '@tallerlab/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { z } from 'zod';
import { Campo } from '@/components/configuracion/campo';
import { CamposMantenimiento, datosMantenimiento } from '@/components/moto/campos-mantenimiento';
import { CamposVehiculo } from '@/components/moto/campos-vehiculo';
import { Button } from '@/components/ui/button';
import { ErrorApi } from '@/lib/api';
import { useSesion } from '@/lib/sesion';
import { datosMotor } from '@/lib/vehiculos';

interface Props {
  readonly placa: string;
  readonly alRegistrar: (moto: MotoEncontrada) => void;
}

/**
 * La placa no está registrada: recepción da de alta la moto y su dueño sin salir
 * de la recepción. Si el celular ya es de un cliente, la moto queda a su nombre.
 */
export function MotoNueva({ placa, alRegistrar }: Props) {
  const { api } = useSesion();
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function clienteId(f: FormData): Promise<{ id: string; nombre: string }> {
    const telefono = String(f.get('telefono'));
    try {
      const nuevo = await api('/clientes', perfilCliente, {
        metodo: 'POST',
        cuerpo: {
          nombre: f.get('nombre'),
          telefono,
          email: f.get('email'),
          aceptaTratamientoDatos: f.get('acepta') === 'on',
        },
      });
      return { id: nuevo.id, nombre: nuevo.nombre };
    } catch (e) {
      if (!(e instanceof ErrorApi && e.status === 409)) throw e;
      const [existente] = await api(
        `/clientes?q=${encodeURIComponent(telefono)}`,
        z.array(clienteEnTaller),
      );
      if (!existente) throw e;
      return { id: existente.id, nombre: existente.nombre };
    }
  }

  async function registrar(f: FormData) {
    setEnviando(true);
    setError(null);
    try {
      const dueno = await clienteId(f);
      const m = await api(`/clientes/${dueno.id}/motos`, esquemaMoto, {
        metodo: 'POST',
        cuerpo: {
          placa: f.get('placa'),
          marca: f.get('marca'),
          modelo: f.get('modelo'),
          anio: Number(f.get('anio')),
          ...datosMotor(f),
          kmActual: Number(f.get('km')),
          ...datosMantenimiento(f),
        },
      });
      alRegistrar({ ...m, cliente: dueno.nombre });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el vehículo');
      setEnviando(false);
    }
  }

  return (
    <form action={registrar} className="grid gap-4 rounded-xl bg-card p-4 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <h3 className="font-heading text-xl font-semibold">Vehículo nuevo en el taller</h3>
        <p className="text-sm text-muted-foreground">
          Regístralo aquí y sigue con la recepción. El correo es opcional.
        </p>
      </div>
      <CamposVehiculo placaInicial={placa} />
      <Campo etiqueta="Kilometraje" name="km" type="number" inputMode="numeric" min={0} required />
      <CamposMantenimiento />
      <Campo etiqueta="Nombre del dueño" name="nombre" autoComplete="off" required minLength={2} />
      <Campo
        etiqueta="Celular del dueño"
        name="telefono"
        type="tel"
        inputMode="tel"
        placeholder="300 123 4567"
        required
      />
      <Campo
        etiqueta="Correo del dueño (opcional)"
        name="email"
        type="email"
        inputMode="email"
        autoComplete="off"
        placeholder="nombre@correo.example"
      />
      <label className="flex items-start gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="acepta" required className="mt-1 size-4" />
        <span>
          El dueño autoriza el tratamiento de sus datos según la{' '}
          <Link href="/privacidad" className="text-primary underline" target="_blank">
            política de datos
          </Link>
          .
        </span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {error}
        </p>
      )}
      <Button
        type="submit"
        size="lg"
        className="h-11 sm:col-span-2 sm:justify-self-start"
        disabled={enviando}
      >
        {enviando ? 'Guardando…' : 'Registrar y seguir'}
      </Button>
    </form>
  );
}
