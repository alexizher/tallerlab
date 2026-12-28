'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Campo } from '@/components/configuracion/campo';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';
import { responsableDeDatos, useTaller } from '@/lib/taller';
import { IngresoCodigo } from './ingreso-codigo';

export function FormularioRegistro() {
  const { registrarCliente } = useSesion();
  const responsable = responsableDeDatos(useTaller());
  const [registrado, setRegistrado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function registrar(formulario: FormData) {
    try {
      await registrarCliente({
        email: String(formulario.get('email')).trim(),
        nombre: String(formulario.get('nombre')).trim(),
        aceptaTratamientoDatos: true,
      });
      setRegistrado(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear la cuenta');
    }
  }

  if (registrado) {
    return (
      <div className="flex flex-col gap-4">
        <p className="font-medium text-estado-listo">
          Cuenta creada. Ahora entra con un código a tu correo.
        </p>
        <IngresoCodigo />
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void registrar(new FormData(e.currentTarget));
      }}
      className="flex flex-col gap-4"
    >
      <Campo etiqueta="Nombre" name="nombre" autoComplete="name" required minLength={2} />
      <Campo etiqueta="Correo" name="email" type="email" autoComplete="email" required />
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="acepta" required className="mt-1" />
        <span>
          Autorizo {responsable ? `a ${responsable}` : 'al taller'} a tratar mis datos para
          gestionar mis reservas y mantenimientos, según la{' '}
          <Link href="/privacidad" className="text-primary underline">
            política de tratamiento de datos
          </Link>{' '}
          (Ley 1581 de 2012).
        </span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg">
        Crear cuenta
      </Button>
    </form>
  );
}
