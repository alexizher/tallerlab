'use client';

import { type Personal as FilaPersonal, personal, type Rol } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';
import { Aviso, Campo, type Mensaje, textoError } from './campo';

const NOMBRE_ROL: Partial<Record<Rol, string>> = {
  ADMIN: 'Admin',
  RECEPCION: 'Recepción',
  MECANICO: 'Mecánico',
};

/** El admin crea al personal; cada persona pone su contraseña con el enlace del correo. */
export function Personal() {
  const { api, estado } = useSesion();
  const yo = estado.tipo === 'activa' ? estado.sesion.usuario.id : null;
  const [lista, setLista] = useState<readonly FilaPersonal[] | null>(null);
  const [mensaje, setMensaje] = useState<Mensaje>(null);
  const [version, setVersion] = useState(0);
  const [confirmando, setConfirmando] = useState<string | null>(null);

  useEffect(() => {
    api('/usuarios/personal', z.array(personal)).then(setLista, () =>
      setMensaje({ tipo: 'error', texto: 'No se pudo cargar el personal.' }),
    );
  }, [api, version]);

  const recargar = () => setVersion((v) => v + 1);

  async function crear(f: FormData) {
    const email = String(f.get('email'));
    try {
      await api('/usuarios/personal', z.object({ id: z.uuid() }), {
        metodo: 'POST',
        cuerpo: { nombre: f.get('nombre'), email, rol: f.get('rol') },
      });
      setMensaje({ tipo: 'ok', texto: `Listo. Le llegó a ${email} el enlace para su contraseña.` });
      recargar();
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    }
  }

  async function alternar(p: FilaPersonal) {
    try {
      await api(`/usuarios/${p.id}/activo`, z.null(), {
        metodo: 'PATCH',
        cuerpo: { activo: !p.activo },
      });
      setMensaje(null);
      recargar();
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    }
  }

  async function hacerAdmin(p: FilaPersonal) {
    try {
      await api(`/usuarios/${p.id}/rol`, z.null(), { metodo: 'PATCH', cuerpo: { rol: 'ADMIN' } });
      setConfirmando(null);
      setMensaje({ tipo: 'ok', texto: `${p.nombre ?? p.email} ya es administrador.` });
      recargar();
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    }
  }

  async function reenviar(p: FilaPersonal) {
    try {
      await api(`/usuarios/${p.id}/enlace-clave`, z.null(), { metodo: 'POST' });
      setMensaje({ tipo: 'ok', texto: `Enlace enviado a ${p.email}.` });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    }
  }

  return (
    <section aria-labelledby="titulo-personal" className="flex max-w-2xl flex-col gap-6">
      <div>
        <h2 id="titulo-personal" className="font-heading text-2xl font-bold">
          Personal
        </h2>
        <p className="text-muted-foreground">
          Quienes entran al taller. Cada persona recibe un correo para poner su contraseña; nadie
          más la conoce.
        </p>
      </div>

      {!lista ? (
        <p className="text-muted-foreground">Cargando…</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-lg bg-card">
          {lista.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className={p.activo ? 'flex-1' : 'flex-1 text-muted-foreground'}>
                <p className="font-medium">
                  {p.nombre ?? p.email}
                  {p.id === yo && <span className="font-normal text-muted-foreground"> (tú)</span>}
                </p>
                <p className="text-sm text-muted-foreground">
                  {NOMBRE_ROL[p.rol]} · {p.email}
                  {!p.activo && ' · Sin acceso'}
                  {p.activo && !p.claveDefinida && ' · Falta que ponga su contraseña'}
                </p>
                {confirmando === p.id && (
                  <p className="text-sm">
                    Un administrador ve y cambia todo, y luego no se le puede quitar ese rol.
                  </p>
                )}
              </div>
              {p.rol !== 'ADMIN' && (
                <div className="flex flex-wrap gap-2">
                  {p.activo && (
                    <Button variant="outline" size="sm" onClick={() => void reenviar(p)}>
                      {p.claveDefinida
                        ? 'Enviar enlace para cambiar contraseña'
                        : 'Reenviar enlace'}
                    </Button>
                  )}
                  <Button variant="outline" size="sm" onClick={() => void alternar(p)}>
                    {p.activo ? 'Quitar acceso' : 'Devolver acceso'}
                  </Button>
                  {p.activo &&
                    (confirmando === p.id ? (
                      <>
                        <Button size="sm" onClick={() => void hacerAdmin(p)}>
                          Sí, hacer administrador
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setConfirmando(null)}>
                          Cancelar
                        </Button>
                      </>
                    ) : (
                      <Button variant="outline" size="sm" onClick={() => setConfirmando(p.id)}>
                        Hacer administrador
                      </Button>
                    ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <form action={crear} className="flex flex-col gap-4 rounded-lg border border-border p-4">
        <h3 className="font-heading text-lg font-semibold">Agregar persona</h3>
        <Campo etiqueta="Nombre" name="nombre" required minLength={2} maxLength={80} />
        <Campo etiqueta="Correo" name="email" type="email" required maxLength={254} />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">Rol</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="rol" value="MECANICO" defaultChecked /> Mecánico
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="rol" value="RECEPCION" /> Recepción
          </label>
        </fieldset>
        <Button type="submit" className="self-start">
          Agregar y enviar enlace
        </Button>
      </form>
      <Aviso mensaje={mensaje} />
    </section>
  );
}
