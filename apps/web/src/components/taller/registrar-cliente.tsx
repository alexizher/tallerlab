'use client';

import { perfilCliente } from '@tallerlab/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { Campo } from '@/components/configuracion/campo';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';

/** Recepción registra al cliente en el mostrador. Basta nombre y celular. */
export function RegistrarCliente({ alRegistrar }: { alRegistrar: (id: string) => void }) {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function registrar(formulario: FormData) {
    const documento = String(formulario.get('documento') ?? '').trim();
    try {
      const cliente = await api('/clientes', perfilCliente, {
        metodo: 'POST',
        cuerpo: {
          nombre: formulario.get('nombre'),
          telefono: formulario.get('telefono'),
          email: String(formulario.get('email') ?? '').trim(),
          ...(documento ? { documento } : {}),
          aceptaTratamientoDatos: formulario.get('acepta') === 'on',
        },
      });
      setError(null);
      setAbierto(false);
      alRegistrar(cliente.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el cliente');
    }
  }

  if (!abierto) {
    return (
      <Button className="self-start" onClick={() => setAbierto(true)}>
        Registrar cliente
      </Button>
    );
  }

  return (
    <form action={registrar} className="grid gap-4 rounded-xl bg-card p-5 sm:grid-cols-2">
      <h2 className="font-heading text-xl font-semibold sm:col-span-2">Cliente nuevo</h2>
      <Campo etiqueta="Nombre" name="nombre" autoComplete="off" required minLength={2} />
      <Campo
        etiqueta="Celular"
        name="telefono"
        type="tel"
        inputMode="tel"
        placeholder="300 123 4567"
        required
      />
      <Campo
        etiqueta="Correo (opcional)"
        name="email"
        type="email"
        ayuda="Sin correo el cliente sigue su vehículo por el enlace que le mandas."
      />
      <Campo etiqueta="Cédula (opcional)" name="documento" inputMode="numeric" />
      <label className="flex items-start gap-2 text-sm sm:col-span-2">
        <input type="checkbox" name="acepta" required className="mt-1 size-4" />
        <span>
          El cliente autoriza el tratamiento de sus datos según la{' '}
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
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit">Guardar cliente</Button>
        <Button type="button" variant="ghost" onClick={() => setAbierto(false)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
