'use client';

import {
  altaUsuarioPanel,
  type UsuarioPanel,
  type UsuariosPanel,
  usuariosPanel,
} from '@tallerlab/contracts';
import { type FormEvent, useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ErrorApi, peticion } from '@/lib/api';
import { RUTA, textoError } from './comun';

const USUARIOS = `${RUTA}/usuarios`;

/** Quién entra a este panel. */
export function UsuariosPlataforma({
  token,
  salir,
}: {
  readonly token: string;
  readonly salir: () => void;
}) {
  const [datos, setDatos] = useState<UsuariosPanel | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    peticion(USUARIOS, usuariosPanel, { token }).then(
      (lista) => {
        if (vigente) setDatos(lista);
      },
      (fallo: unknown) => {
        if (!vigente) return;
        if (fallo instanceof ErrorApi && fallo.status === 401) salir();
        else setError(textoError(fallo));
      },
    );
    return () => {
      vigente = false;
    };
  }, [salir, token]);

  /** Corre un cambio y devuelve si salió bien; `tarea` dice qué avisar al terminar. */
  async function hacer(tarea: () => Promise<string>): Promise<boolean> {
    setOcupado(true);
    setAviso(null);
    setError(null);
    try {
      setAviso(await tarea());
      return true;
    } catch (fallo) {
      if (fallo instanceof ErrorApi && fallo.status === 401) salir();
      setError(textoError(fallo));
      return false;
    } finally {
      setOcupado(false);
    }
  }

  async function agregar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulario = e.currentTarget;
    const campos = new FormData(formulario);
    const email = String(campos.get('email'));
    const creado = await hacer(async () => {
      const alta = await peticion(USUARIOS, altaUsuarioPanel, {
        token,
        metodo: 'POST',
        cuerpo: { nombre: campos.get('nombre'), email },
      });
      setDatos({ usuarios: alta.usuarios });
      return alta.correoEnviado
        ? `Enviamos a ${email} el enlace para poner su contraseña. Vence en 3 días.`
        : 'La cuenta quedó creada, pero el correo no salió. Usa "Enviar enlace" para intentarlo otra vez.';
    });
    if (creado) formulario.reset();
  }

  const cambiarAcceso = ({ id, email }: UsuarioPanel, activo: boolean) =>
    hacer(async () => {
      const ruta = `${USUARIOS}/${id}/activo`;
      setDatos(await peticion(ruta, usuariosPanel, { token, metodo: 'PATCH', cuerpo: { activo } }));
      return activo ? `${email} puede entrar otra vez.` : `${email} ya no puede entrar.`;
    });

  const enviarEnlace = ({ id, email }: UsuarioPanel) =>
    hacer(async () => {
      await peticion(`${USUARIOS}/${id}/enlace-clave`, z.null(), { token, metodo: 'POST' });
      return `Enviamos el enlace a ${email}.`;
    });

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section
        aria-labelledby="titulo-usuarios"
        className="min-w-0 space-y-4 rounded-xl border bg-card p-4 sm:p-5"
      >
        <h2 id="titulo-usuarios" className="font-heading text-2xl font-semibold">
          Usuarios del panel
        </h2>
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
        {!datos && !error && (
          <p role="status" className="text-sm">
            Cargando usuarios…
          </p>
        )}
        {datos && (
          <ul className="divide-y text-sm">
            {datos.usuarios.map((usuario) => (
              <Usuario
                key={usuario.id}
                usuario={usuario}
                ocupado={ocupado}
                cambiarAcceso={cambiarAcceso}
                enviarEnlace={enviarEnlace}
              />
            ))}
          </ul>
        )}
      </section>
      <form
        aria-labelledby="titulo-agregar-usuario"
        onSubmit={(e) => void agregar(e)}
        className="space-y-4 rounded-xl border bg-card p-4 sm:p-5"
      >
        <div className="space-y-1">
          <h2 id="titulo-agregar-usuario" className="font-heading text-xl font-semibold">
            Agregar usuario
          </h2>
          <p className="text-sm text-muted-foreground">
            Podrá entrar a cualquier taller, cambiar planes y precios, y administrar estos usuarios.
          </p>
        </div>
        <label className="flex flex-col gap-1 text-sm">
          <span>Nombre</span>
          <Input name="nombre" autoComplete="off" minLength={2} maxLength={80} required />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span>Correo</span>
          <Input name="email" type="email" autoComplete="off" maxLength={254} required />
        </label>
        <Button type="submit" disabled={ocupado}>
          Agregar y enviar enlace
        </Button>
      </form>
    </div>
  );
}

function Usuario({
  usuario,
  ocupado,
  cambiarAcceso,
  enviarEnlace,
}: {
  readonly usuario: UsuarioPanel;
  readonly ocupado: boolean;
  readonly cambiarAcceso: (usuario: UsuarioPanel, activo: boolean) => Promise<boolean>;
  readonly enviarEnlace: (usuario: UsuarioPanel) => Promise<boolean>;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const { nombre, email, activo, claveDefinida, esPropia, esPrincipal } = usuario;
  const estado = [
    activo ? 'Con acceso' : 'Sin acceso',
    esPrincipal && 'Cuenta principal',
    esPropia && 'Eres tú',
    activo && !claveDefinida && 'Falta que ponga su contraseña',
  ].filter(Boolean);

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-3" aria-label={email ?? ''}>
      <div className="min-w-0">
        <p className="font-medium">{nombre ?? 'Sin nombre'}</p>
        <p className="break-all">{email}</p>
        <p className="text-muted-foreground">{estado.join(' · ')}</p>
      </div>
      {confirmando ? (
        <div className="flex flex-wrap items-center gap-2">
          <span>¿Quitarle el acceso?</span>
          <Button
            type="button"
            variant="destructive"
            disabled={ocupado}
            onClick={() => void cambiarAcceso(usuario, false).then(() => setConfirmando(false))}
          >
            Sí, quitar
          </Button>
          <Button type="button" variant="outline" onClick={() => setConfirmando(false)}>
            Cancelar
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {activo && !esPropia && (
            <Button
              type="button"
              variant="outline"
              disabled={ocupado}
              onClick={() => void enviarEnlace(usuario)}
            >
              Enviar enlace
            </Button>
          )}
          {activo && !esPropia && !esPrincipal && (
            <Button
              type="button"
              variant="outline"
              disabled={ocupado}
              onClick={() => setConfirmando(true)}
            >
              Quitar acceso
            </Button>
          )}
          {!activo && (
            <Button
              type="button"
              variant="outline"
              disabled={ocupado}
              onClick={() => void cambiarAcceso(usuario, true)}
            >
              Devolver acceso
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
