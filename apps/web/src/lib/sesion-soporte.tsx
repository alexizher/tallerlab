'use client';

import { type ReactNode, useContext, useEffect, useMemo, useRef } from 'react';
import { ErrorApi, peticion, peticionArchivo } from './api';
import { Contexto, type ContextoSesion } from './sesion';

const MOTIVO_MINIMO = 3;

/**
 * Hace que los componentes de configuración de un taller trabajen desde el panel de
 * plataforma: sus rutas cuelgan de la ficha y cada cambio lleva el motivo.
 */
export function ProveedorSesionSoporte({
  ruta: base,
  token,
  motivo,
  alVencer,
  alGuardar,
  children,
}: {
  readonly ruta: string;
  readonly token: string;
  readonly motivo: string;
  readonly alVencer: () => void;
  readonly alGuardar: () => void;
  readonly children: ReactNode;
}) {
  const original = useContext(Contexto);
  if (!original) throw new Error('ProveedorSesionSoporte debe usarse dentro de ProveedorSesion');
  const motivoActual = useMotivo(motivo);
  const valor = useMemo<ContextoSesion>(() => {
    const revisarSesion = (error: unknown): never => {
      if (error instanceof ErrorApi && error.status === 401) alVencer();
      throw error;
    };
    const archivoConCabeceras = (ruta: string) =>
      peticionArchivo(`${base}${ruta}`, token).catch(revisarSesion);
    return {
      ...original,
      async api(ruta, esquema, opciones = {}) {
        const cambia = opciones.metodo !== undefined && opciones.metodo !== 'GET';
        const porQue = motivoActual.current.trim();
        if (cambia && porQue.length < MOTIVO_MINIMO)
          throw new Error('Escribe el motivo del cambio antes de guardar.');
        const consulta = cambia ? `?${new URLSearchParams({ motivo: porQue })}` : '';
        const respuesta = await peticion(`${base}${ruta}${consulta}`, esquema, {
          ...opciones,
          token,
        }).catch(revisarSesion);
        if (cambia && !ruta.endsWith('/vista-previa')) alGuardar();
        return respuesta;
      },
      archivoConCabeceras,
      archivo: async (ruta) => (await archivoConCabeceras(ruta)).blob,
    };
  }, [alGuardar, alVencer, base, motivoActual, original, token]);
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/** Referencia al motivo escrito: escribirlo no debe recargar la configuración. */
function useMotivo(motivo: string) {
  const referencia = useRef(motivo);
  useEffect(() => {
    referencia.current = motivo;
  }, [motivo]);
  return referencia;
}
