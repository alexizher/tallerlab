'use client';

import {
  MIN_CLAVE,
  registroIniciado,
  slugDisponible,
  sugerirSlug,
  tallerCreado,
  type SlugDisponible,
  type VehiculosAtendidos,
} from '@tallerlab/contracts';
import { useState } from 'react';
import { OpcionesVehiculos } from '@/components/configuracion/opciones-vehiculos';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ErrorApi, peticion } from '@/lib/api';
import { normalizarCelular } from '@/lib/celular';
import type { TextosDireccion } from '@/lib/plan-registro';

const MOTIVOS: Record<NonNullable<SlugDisponible['motivo']>, string> = {
  INVALIDO: 'Usa solo letras minúsculas, números y guiones.',
  RESERVADO: 'Ese nombre está reservado.',
  EN_USO: 'Ese nombre ya está en uso.',
};

interface Datos {
  nombreTaller: string;
  slug: string;
  nit: string;
  nombreAdmin: string;
  whatsapp: string;
  email: string;
  password: string;
}

const VACIO: Datos = {
  nombreTaller: '',
  slug: '',
  nit: '',
  nombreAdmin: '',
  whatsapp: '',
  email: '',
  password: '',
};

function textoDeError(e: unknown): string {
  if (e instanceof ErrorApi && e.status === 429) return 'Demasiados intentos. Espera un minuto.';
  return e instanceof Error ? e.message : 'No se pudo completar. Intenta de nuevo.';
}

export function FormularioCrearTaller({
  diasPrueba,
  direccion,
}: {
  readonly diasPrueba: number;
  readonly direccion: TextosDireccion;
}) {
  const [datos, setDatos] = useState<Datos>(VACIO);
  const [vehiculos, setVehiculos] = useState<VehiculosAtendidos | null>(null);
  const [slugEditado, setSlugEditado] = useState(false);
  const [estadoSlug, setEstadoSlug] = useState<string | null>(null);
  const [paso, setPaso] = useState<'datos' | 'codigo' | 'listo'>('datos');
  const [token, setToken] = useState('');
  const [url, setUrl] = useState('');
  const [claveExistente, setClaveExistente] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  function cambiar(campo: keyof Datos, valor: string) {
    setDatos((d) => {
      const siguiente = { ...d, [campo]: valor };
      if (campo === 'nombreTaller' && !slugEditado) siguiente.slug = sugerirSlug(valor);
      return siguiente;
    });
    if (campo === 'nombreTaller' || campo === 'slug') setEstadoSlug(null);
  }

  async function revisarSlug() {
    if (!datos.slug) return;
    try {
      const r = await peticion(
        `/plataforma/slug-disponible?slug=${encodeURIComponent(datos.slug)}`,
        slugDisponible,
      );
      setEstadoSlug(r.disponible ? 'Disponible.' : MOTIVOS[r.motivo ?? 'INVALIDO']);
    } catch {
      setEstadoSlug(null);
    }
  }

  async function pedirCodigo() {
    setEnviando(true);
    setError(null);
    try {
      const { nit, whatsapp, ...resto } = datos;
      const r = await peticion('/plataforma/registro', registroIniciado, {
        metodo: 'POST',
        cuerpo: {
          ...resto,
          whatsapp: normalizarCelular(whatsapp),
          vehiculos,
          ...(nit.trim() ? { nit } : {}),
        },
      });
      setToken(r.token);
      setPaso('codigo');
    } catch (e) {
      setError(textoDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  async function confirmar(f: FormData) {
    setEnviando(true);
    setError(null);
    try {
      const r = await peticion('/plataforma/registro/confirmar', tallerCreado, {
        metodo: 'POST',
        cuerpo: { token, codigo: String(f.get('codigo')).trim() },
      });
      setUrl(r.url);
      setClaveExistente(r.claveExistente);
      setPaso('listo');
    } catch (e) {
      setError(textoDeError(e));
    } finally {
      setEnviando(false);
    }
  }

  if (paso === 'listo') {
    return (
      <div role="status" className="flex flex-col gap-4">
        <p>
          {diasPrueba > 0
            ? `Tu taller está listo. Tienes ${diasPrueba} días de prueba.`
            : 'Tu taller está listo. Completa el pago de suscripción para activar el acceso.'}
        </p>
        {claveExistente && (
          <p className="text-sm text-muted-foreground">
            Ese correo ya tenía cuenta: entra con la contraseña que ya tenías. Si no la recuerdas,
            usa &quot;¿Olvidaste tu contraseña?&quot; en la pantalla de entrar.
          </p>
        )}
        <a
          href={`${url}/entrar`}
          className="rounded-md bg-primary px-4 py-3 text-center font-medium text-primary-foreground hover:bg-primary/90"
        >
          Entrar a {url.replace(/^https?:\/\//, '')}
        </a>
      </div>
    );
  }

  if (paso === 'codigo') {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void confirmar(new FormData(e.currentTarget));
        }}
        className="flex flex-col gap-4"
      >
        <p>
          Enviamos un código de 6 dígitos a <strong>{datos.email}</strong>. Vence en 30 minutos.
        </p>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="codigo">Código</Label>
          <Input
            id="codigo"
            name="codigo"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" disabled={enviando}>
          {enviando ? 'Creando tu taller…' : 'Crear mi taller'}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setPaso('datos')}>
          Cambiar mis datos
        </Button>
      </form>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void pedirCodigo();
      }}
      className="flex flex-col gap-4"
    >
      <Campo
        id="nombreTaller"
        etiqueta="Nombre del taller"
        valor={datos.nombreTaller}
        onCambio={cambiar}
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="slug">{direccion.etiqueta}</Label>
        <div className="flex items-center gap-2">
          <Input
            id="slug"
            value={datos.slug}
            onChange={(e) => {
              setSlugEditado(true);
              cambiar('slug', e.target.value.toLowerCase());
            }}
            onBlur={() => void revisarSlug()}
            required
          />
          <span className="text-sm text-muted-foreground">.tallerlab.example</span>
        </div>
        {direccion.ayuda && <p className="text-sm text-muted-foreground">{direccion.ayuda}</p>}
        {estadoSlug && <p className="text-sm text-muted-foreground">{estadoSlug}</p>}
      </div>
      <OpcionesVehiculos valor={vehiculos} alCambiar={setVehiculos} />
      <Campo
        id="nit"
        etiqueta="NIT (opcional)"
        valor={datos.nit}
        onCambio={cambiar}
        requerido={false}
      />
      <Campo id="nombreAdmin" etiqueta="Tu nombre" valor={datos.nombreAdmin} onCambio={cambiar} />
      <Campo
        id="whatsapp"
        etiqueta="WhatsApp del taller"
        tipo="tel"
        valor={datos.whatsapp}
        onCambio={cambiar}
        ayuda="Tus clientes te escriben a este número. Celular de 10 dígitos."
      />
      <Campo id="email" etiqueta="Tu correo" tipo="email" valor={datos.email} onCambio={cambiar} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="password">Contraseña</Label>
        <Input
          id="password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_CLAVE}
          maxLength={200}
          value={datos.password}
          onChange={(e) => cambiar('password', e.target.value)}
          required
        />
        <p className="text-sm text-muted-foreground">
          Mínimo {MIN_CLAVE} caracteres. Si ya tienes cuenta en TallerLab, se queda con tu
          contraseña actual.
        </p>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={enviando}>
        {enviando ? 'Enviando código…' : 'Enviarme el código'}
      </Button>
    </form>
  );
}

function Campo(props: {
  id: keyof Datos;
  etiqueta: string;
  valor: string;
  onCambio: (campo: keyof Datos, valor: string) => void;
  tipo?: string;
  requerido?: boolean;
  ayuda?: string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={props.id}>{props.etiqueta}</Label>
      <Input
        id={props.id}
        type={props.tipo ?? 'text'}
        value={props.valor}
        onChange={(e) => props.onCambio(props.id, e.target.value)}
        required={props.requerido ?? true}
      />
      {props.ayuda && <p className="text-sm text-muted-foreground">{props.ayuda}</p>}
    </div>
  );
}
