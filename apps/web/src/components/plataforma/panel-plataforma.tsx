'use client';

import { type CatalogoPanel, catalogoPanel } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { ErrorApi, peticion } from '@/lib/api';
import { ProveedorNombresPlan } from './catalogo-contexto';
import { CatalogoPlataforma } from './catalogo-plataforma';
import { RUTA, textoError } from './comun';
import { Ingreso } from './ingreso-plataforma';
import { MarcoPanel } from './marco-panel';
import { ModelosPlataforma } from './modelos-plataforma';
import { useSesionPlataforma } from './sesion-plataforma';
import { Talleres } from './talleres-plataforma';
import { useUbicacionPanel } from './ubicacion-panel';
import { UsuariosPlataforma } from './usuarios-plataforma';

export function PanelPlataforma() {
  const { token, entrar, renovar, salir } = useSesionPlataforma();
  if (token === undefined)
    return (
      <p role="status" className="grid min-h-svh place-items-center text-sm">
        Abriendo tu sesión…
      </p>
    );
  if (!token) return <Ingreso alEntrar={entrar} />;
  return <Administracion token={token} salir={renovar} cerrarSesion={salir} />;
}

/** `salir` lo llaman las secciones al recibir un 401: renueva el acceso o vuelve al ingreso. */
function Administracion({
  token,
  salir,
  cerrarSesion,
}: {
  readonly token: string;
  readonly salir: () => void;
  readonly cerrarSesion: () => Promise<void>;
}) {
  const { ubicacion, ir } = useUbicacionPanel();
  const [catalogo, setCatalogo] = useState<CatalogoPanel | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    peticion(`${RUTA}/catalogo`, catalogoPanel, { token }).then(
      (datos) => {
        if (vigente) setCatalogo(datos);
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

  return (
    <MarcoPanel
      seccion={ubicacion.seccion}
      alIr={(seccion) => ir({ seccion })}
      cerrarSesion={cerrarSesion}
    >
      <ProveedorNombresPlan catalogo={catalogo}>
        {ubicacion.seccion === 'talleres' && (
          <Talleres token={token} salir={salir} ubicacion={ubicacion} ir={ir} />
        )}
        {ubicacion.seccion === 'modelos' && <ModelosPlataforma token={token} salir={salir} />}
        {ubicacion.seccion === 'usuarios' && <UsuariosPlataforma token={token} salir={salir} />}
        {ubicacion.seccion === 'catalogo' &&
          (catalogo ? (
            <CatalogoPlataforma
              catalogo={catalogo}
              token={token}
              salir={salir}
              alCambiar={setCatalogo}
            />
          ) : (
            <p role={error ? 'alert' : 'status'}>{error ?? 'Cargando planes…'}</p>
          ))}
      </ProveedorNombresPlan>
    </MarcoPanel>
  );
}
