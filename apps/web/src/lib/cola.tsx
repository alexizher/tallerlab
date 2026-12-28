'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { z } from 'zod';
import { almacenIndexedDb } from './almacen-idb';
import type { OpcionesPeticion } from './api';
import {
  type Almacen,
  almacenEnMemoria,
  encolar,
  esFallaDeRed,
  guardarCuerpo,
  type Pendiente,
  recuperarCuerpo,
  vaciarCola,
} from './cola-sin-conexion';
import { useSesion } from './sesion';

const REINTENTO_MS = 30_000;

type Resultado<T> = { readonly encolada: false; readonly datos: T } | { readonly encolada: true };

interface ContextoCola {
  readonly pendientes: readonly Pendiente[];
  /** Sube cada vez que la cola envía algo, para que las vistas recarguen sus datos. */
  readonly enviadas: number;
  /** Envía ya; si no hay red, guarda la petición y la reenvía cuando vuelva. */
  enviarOEncolar<S extends z.ZodType>(
    descripcion: string,
    ruta: string,
    esquema: S,
    opciones: Omit<OpcionesPeticion, 'token'> & { metodo: 'POST' | 'PATCH' },
  ): Promise<Resultado<z.infer<S>>>;
  reintentar(): void;
  descartar(id: number): void;
}

const Contexto = createContext<ContextoCola | null>(null);

function crearAlmacen(): Almacen {
  return typeof indexedDB === 'undefined' ? almacenEnMemoria() : almacenIndexedDb();
}

export function ProveedorCola({ children }: { children: React.ReactNode }) {
  const { api, estado } = useSesion();
  const almacen = useRef<Almacen | null>(null);
  const vaciando = useRef(false);
  const [pendientes, setPendientes] = useState<readonly Pendiente[]>([]);
  const [enviadas, setEnviadas] = useState(0);
  const usuarioId = estado.tipo === 'activa' ? estado.sesion.usuario.id : null;

  const obtenerAlmacen = useCallback(() => (almacen.current ??= crearAlmacen()), []);
  // Cada quien ve y reenvía solo lo suyo; lo de otra persona espera a que ella entre.
  const refrescar = useCallback(async () => {
    const todos = await obtenerAlmacen().listar();
    setPendientes(todos.filter((p) => p.usuarioId === usuarioId));
  }, [obtenerAlmacen, usuarioId]);

  const reintentar = useCallback(async () => {
    if (vaciando.current || !usuarioId) return;
    vaciando.current = true;
    try {
      await vaciarCola(obtenerAlmacen(), usuarioId, async (p) => {
        // Si otra persona entró a mitad del envío, la sesión no lo deja salir y la cola se para.
        await api(p.ruta, z.unknown(), {
          metodo: p.metodo,
          cuerpo: recuperarCuerpo(p.cuerpo),
          comoUsuario: p.usuarioId,
        });
        setEnviadas((n) => n + 1);
      });
    } finally {
      vaciando.current = false;
      await refrescar();
    }
  }, [usuarioId, api, obtenerAlmacen, refrescar]);

  // Al abrir la app, al volver la red y cada 30 s se intenta vaciar la cola.
  useEffect(() => {
    void reintentar();
    const alVolver = () => void reintentar();
    window.addEventListener('online', alVolver);
    const intervalo = setInterval(alVolver, REINTENTO_MS);
    return () => {
      window.removeEventListener('online', alVolver);
      clearInterval(intervalo);
    };
  }, [reintentar]);

  const valor = useMemo<ContextoCola>(
    () => ({
      pendientes,
      enviadas,
      async enviarOEncolar(descripcion, ruta, esquema, opciones) {
        try {
          return { encolada: false, datos: await api(ruta, esquema, opciones) };
        } catch (error) {
          if (!esFallaDeRed(error) || !usuarioId) throw error;
          await encolar(obtenerAlmacen(), {
            usuarioId,
            descripcion,
            ruta,
            metodo: opciones.metodo,
            cuerpo: guardarCuerpo(opciones.cuerpo),
          });
          await refrescar();
          return { encolada: true };
        }
      },
      reintentar: () => void reintentar(),
      descartar: (id) => void obtenerAlmacen().quitar(id).then(refrescar),
    }),
    [pendientes, enviadas, api, obtenerAlmacen, refrescar, reintentar, usuarioId],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useCola(): ContextoCola {
  const contexto = useContext(Contexto);
  if (!contexto) throw new Error('useCola debe usarse dentro de ProveedorCola');
  return contexto;
}
