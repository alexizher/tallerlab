'use client';

import { sesionParaLaPantalla } from '@/lib/roles';
import { type Sesion, sesion as esquemaSesion } from '@tallerlab/contracts';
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
import { ErrorApi, type OpcionesPeticion, peticion, peticionArchivo, peticionBinaria } from './api';
import {
  crearRenovador,
  enTurno,
  esFallaPasajera,
  recuperarConPaciencia,
  renovarOSalir,
  salidaPendiente,
} from './renovacion';

type Estado = { tipo: 'cargando' } | { tipo: 'anonimo' } | { tipo: 'activa'; sesion: Sesion };

export interface ContextoSesion {
  readonly estado: Estado;
  entrarPersonal(email: string, password: string): Promise<void>;
  /** Pide el código de acceso al correo de un cliente. */
  pedirCodigo(email: string): Promise<void>;
  entrarConCodigo(email: string, codigo: string): Promise<void>;
  entrarConEnlace(token: string): Promise<void>;
  registrarCliente(datos: {
    email: string;
    nombre: string;
    aceptaTratamientoDatos: true;
  }): Promise<void>;
  salir(): Promise<void>;
  /**
   * Petición autenticada; si el token venció, renueva la sesión una vez y reintenta.
   * Con `comoUsuario`, no sale si la sesión ya es de otra persona (se revisa en cada intento).
   */
  api<S extends z.ZodType>(
    ruta: string,
    esquema: S,
    opciones?: Omit<OpcionesPeticion, 'token'> & { comoUsuario?: string },
  ): Promise<z.infer<S>>;
  archivo(ruta: string): Promise<Blob>;
  /** El archivo con las cabeceras de la respuesta (por ejemplo, X-Comprobante-Key). */
  archivoConCabeceras(ruta: string): Promise<{ blob: Blob; cabeceras: Headers }>;
}

/** Con mala señal, una renovación colgada no debe frenar a quien quiere entrar. */
const LIMITE_SESION_MS = 15_000;

/** Una sola para toda la página: la cookie de sesión también es una sola. */
const pedirRenovacion = crearRenovador(() =>
  enTurno(() => renovarOSalir(pedirSesion, pedirSalida)),
);

function pedirSesion(): Promise<Sesion> {
  return peticion('/auth/refresh', esquemaSesion, { metodo: 'POST', limiteMs: LIMITE_SESION_MS });
}

function pedirSalida(): Promise<null> {
  return peticion('/auth/logout', z.null(), { metodo: 'POST', limiteMs: LIMITE_SESION_MS });
}

/** TypeError: quien llama lo trata como falta de red y no pierde la petición. */
const sesionDeOtraPersona = () => new TypeError('La sesión es de otra persona');

export const Contexto = createContext<ContextoSesion | null>(null);

export function ProveedorSesion({ children }: { children: React.ReactNode }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });
  const token = useRef<string | null>(null);
  // Dueño del token: cambia en el mismo momento que el token.
  const usuario = useRef<string | null>(null);
  // Sube cuando alguien entra o sale: una renovación pedida antes ya no se aplica.
  const generacion = useRef(0);

  const aplicar = useCallback((nueva: Sesion | null) => {
    token.current = nueva?.accessToken ?? null;
    usuario.current = nueva?.usuario.id ?? null;
    setEstado(
      nueva ? { tipo: 'activa', sesion: sesionParaLaPantalla(nueva) } : { tipo: 'anonimo' },
    );
  }, []);

  /** Entrar o salir: reemplaza la sesión y descarta las renovaciones en curso. */
  const cambiar = useCallback(
    (nueva: Sesion | null) => {
      generacion.current += 1;
      aplicar(nueva);
    },
    [aplicar],
  );

  const entrar = useCallback(
    async (ruta: string, cuerpo: unknown) => {
      await enTurno(async () => {
        const nueva = await peticion(ruta, esquemaSesion, { metodo: 'POST', cuerpo });
        salidaPendiente.olvidar();
        cambiar(nueva);
      });
    },
    [cambiar],
  );

  /** Dice si se puede repetir lo que pidió `dueno`. */
  const renovar = useCallback(
    async (dueno: string | null): Promise<boolean> => {
      const pedidaEn = generacion.current;
      const resultado = await pedirRenovacion().catch((error: unknown) => {
        // Sin red o con la API caída la sesión sigue: la tablet no debe perderla por un corte.
        // TypeError, para que la cola guarde lo que hizo el mecánico y lo envíe después.
        if (esFallaPasajera(error))
          throw new TypeError('No hay conexión con el servidor. Intenta otra vez.', {
            cause: error,
          });
        return null;
      });
      if (generacion.current !== pedidaEn) throw sesionDeOtraPersona();
      aplicar(resultado);
      // Otra pestaña cambió de cuenta: lo que pidió una persona no sale a nombre de otra.
      if (resultado && dueno !== null && dueno !== resultado.usuario.id)
        throw sesionDeOtraPersona();
      return resultado !== null;
    },
    [aplicar],
  );

  // Al cargar la app se intenta recuperar la sesión con la cookie. Si alguien entra
  // mientras tanto, manda esa sesión.
  useEffect(() => {
    const control = new AbortController();
    const pedidaEn = generacion.current;
    const terminar = (recuperada: Sesion | null) => {
      if (control.signal.aborted || token.current || generacion.current !== pedidaEn) return;
      aplicar(recuperada);
    };
    recuperarConPaciencia(pedirRenovacion, control.signal).then(terminar, () => terminar(null));
    return () => control.abort();
  }, [aplicar]);

  const conReintento = useCallback(
    async <T,>(llamada: () => Promise<T>): Promise<T> => {
      const dueno = usuario.current;
      try {
        return await llamada();
      } catch (error) {
        if (error instanceof ErrorApi && error.status === 401 && (await renovar(dueno)))
          return llamada();
        throw error;
      }
    },
    [renovar],
  );

  const valor = useMemo<ContextoSesion>(
    () => ({
      estado,
      entrarPersonal: (email, password) => entrar('/auth/login', { email, password }),
      async pedirCodigo(email) {
        await peticion('/auth/otp/solicitar', z.unknown(), { metodo: 'POST', cuerpo: { email } });
      },
      entrarConCodigo: (email, codigo) => entrar('/auth/otp/verificar', { email, codigo }),
      entrarConEnlace: (token) => entrar('/auth/enlace', { token }),
      async registrarCliente(datos) {
        await peticion('/auth/registro', z.unknown(), { metodo: 'POST', cuerpo: datos });
      },
      async salir() {
        // Queda anotado hasta que la API confirme: sin señal, la cookie seguiría sirviendo.
        salidaPendiente.anotar();
        cambiar(null);
        await enTurno(async () => {
          // Si alguien entró antes de este turno, la cookie ya es de esa persona.
          if (salidaPendiente.hay()) await pedirSalida().then(salidaPendiente.olvidar, () => null);
        });
      },
      api: (ruta, esquema, { comoUsuario, ...opciones } = {}) =>
        conReintento(() => {
          if (comoUsuario !== undefined && usuario.current !== comoUsuario)
            return Promise.reject(sesionDeOtraPersona());
          return peticion(ruta, esquema, { ...opciones, token: token.current });
        }).then((resultado) => {
          if (opciones.metodo && opciones.metodo !== 'GET')
            window.dispatchEvent(new Event('tallerlab:pendientes-cambiaron'));
          return resultado;
        }),
      archivo: (ruta) => conReintento(() => peticionBinaria(ruta, token.current)),
      archivoConCabeceras: (ruta) => conReintento(() => peticionArchivo(ruta, token.current)),
    }),
    [estado, cambiar, entrar, conReintento],
  );

  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

export function useSesion(): ContextoSesion {
  const contexto = useContext(Contexto);
  if (!contexto) throw new Error('useSesion debe usarse dentro de ProveedorSesion');
  return contexto;
}
