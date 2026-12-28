'use client';

import { type FichaPanelPlataforma, fichaPanelPlataforma } from '@tallerlab/contracts';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ErrorApi, peticion } from '@/lib/api';
import { CLASE_SELECT, RUTA, textoError } from './comun';

const ROLES = { ADMIN: 'Administración', RECEPCION: 'Recepción', MECANICO: 'Mecánico' } as const;

/** Quién entra al taller y el reenvío del enlace para poner la contraseña. */
export function PersonalTaller({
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
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const activos = ficha.personal.filter(({ activo, email }) => activo && email);

  async function invitar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulario = e.currentTarget;
    const datos = new FormData(formulario);
    setOcupado(true);
    setAviso(null);
    setError(null);
    try {
      alCambiar(
        await peticion(`${RUTA}/talleres/${ficha.taller.id}/invitaciones`, fichaPanelPlataforma, {
          token,
          metodo: 'POST',
          cuerpo: { usuarioId: datos.get('usuarioId'), motivo: datos.get('motivo') },
        }),
      );
      formulario.reset();
      setAviso('Enlace enviado.');
    } catch (fallo) {
      if (fallo instanceof ErrorApi && fallo.status === 401) salir();
      else setError(textoError(fallo));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <details className="rounded-lg border p-3">
      <summary className="cursor-pointer font-medium">Personal ({ficha.personal.length})</summary>
      <div className="mt-3 space-y-4">
        {ficha.personal.length === 0 ? (
          <p className="text-sm text-muted-foreground">El taller no tiene personal.</p>
        ) : (
          <ul className="divide-y text-sm">
            {ficha.personal.map((persona) => (
              <li key={persona.id} className="py-2">
                <p className="break-all">
                  {persona.nombre ?? 'Sin nombre'} · {persona.email ?? 'sin correo'}
                </p>
                <p className="text-muted-foreground">
                  {ROLES[persona.rol]} · {persona.activo ? 'Activo' : 'Inactivo'}
                  {!persona.claveDefinida && ' · Falta que ponga su contraseña'}
                </p>
              </li>
            ))}
          </ul>
        )}
        {activos.length > 0 && (
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => void invitar(e)}>
            <label className="flex flex-col gap-1 text-sm">
              Enviar enlace de contraseña a
              <select name="usuarioId" className={CLASE_SELECT}>
                {activos.map(({ id, email }) => (
                  <option key={id} value={id}>
                    {email}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span>Motivo del envío</span>
              <Input name="motivo" minLength={3} maxLength={500} required />
            </label>
            <Button type="submit" variant="outline" className="w-fit" disabled={ocupado}>
              {ocupado ? 'Enviando…' : 'Enviar enlace'}
            </Button>
          </form>
        )}
        {aviso && (
          <p role="status" className="text-sm">
            {aviso}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </details>
  );
}
