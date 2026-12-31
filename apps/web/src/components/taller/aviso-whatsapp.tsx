'use client';

import { type ConfiguracionTaller, configuracionTaller } from '@tallerlab/contracts';
import { useEffect, useId, useState } from 'react';
import { textoError } from '@/components/configuracion/campo';
import { CLAVE_WHATSAPP_LUEGO, leerWhatsapp, tocaPedirWhatsapp } from '@/lib/aviso-whatsapp';
import { useSesion } from '@/lib/sesion';

/** Para la administración de un taller sin WhatsApp: se llena aquí, sin ir a Configuración. */
export function AvisoWhatsapp() {
  const { api, estado } = useSesion();
  const esAdmin = estado.tipo === 'activa' && estado.sesion.usuario.rol === 'ADMIN';
  const titulo = useId();
  const [configuracion, setConfiguracion] = useState<ConfiguracionTaller | null>(null);
  const [visible, setVisible] = useState(false);
  const [guardado, setGuardado] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!esAdmin) return;
    let vigente = true;
    api('/configuracion', configuracionTaller).then(
      (c) => {
        if (!vigente) return;
        setConfiguracion(c);
        setVisible(tocaPedirWhatsapp(c, localStorage.getItem(CLAVE_WHATSAPP_LUEGO), Date.now()));
      },
      // Es una ayuda: si falla, el tablero sigue igual.
      () => undefined,
    );
    return () => {
      vigente = false;
    };
  }, [api, esAdmin]);

  async function guardar(texto: string) {
    const whatsapp = leerWhatsapp(texto);
    if (!whatsapp) {
      setError('Escribe un celular de 10 dígitos que empiece por 3.');
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      await api('/configuracion', configuracionTaller, { metodo: 'PATCH', cuerpo: { whatsapp } });
      setGuardado(true);
    } catch (e) {
      setError(textoError(e));
    } finally {
      setGuardando(false);
    }
  }

  if (!visible || !configuracion) return null;
  if (guardado)
    return (
      <p role="status" className="rounded-xl bg-estado-listo px-4 py-3 text-lg text-white">
        Listo. Tus clientes ya pueden escribirte por WhatsApp.
      </p>
    );

  return (
    <section
      aria-labelledby={titulo}
      className="flex flex-col gap-3 rounded-2xl bg-grafito p-4 text-white lg:flex-row lg:items-end lg:justify-between lg:gap-8"
    >
      <div className="flex flex-col gap-1">
        <h2 id={titulo} className="font-heading text-2xl leading-tight font-semibold">
          {configuracion.correoContacto
            ? 'Tus clientes no tienen tu WhatsApp'
            : 'Tus clientes no tienen cómo escribirte'}
        </h2>
        <p className="text-lg text-white/85">Escribe tu WhatsApp una vez y sale en tu página.</p>
      </div>
      <form
        noValidate
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          void guardar(String(new FormData(e.currentTarget).get('whatsapp') ?? ''));
        }}
      >
        <div className="flex flex-1 flex-col gap-1.5 lg:w-60">
          <label htmlFor={`${titulo}-numero`} className="font-medium">
            WhatsApp del taller
          </label>
          <input
            id={`${titulo}-numero`}
            name="whatsapp"
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            placeholder="Ej.: 300 123 4567"
            aria-invalid={error !== null}
            aria-describedby={error ? `${titulo}-error` : undefined}
            className="min-h-14 w-full rounded-lg bg-white px-3 text-xl text-grafito tabular-nums placeholder:text-muted-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring"
          />
          {error && (
            <p
              id={`${titulo}-error`}
              role="alert"
              className="rounded-lg bg-white px-3 py-2 text-destructive"
            >
              {error}
            </p>
          )}
        </div>
        <button
          type="submit"
          disabled={guardando}
          className="min-h-14 rounded-xl bg-white px-6 text-xl font-medium text-grafito hover:bg-white/90 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-sidebar-ring disabled:opacity-60"
        >
          {guardando ? 'Guardando…' : 'Guardar'}
        </button>
        <button
          type="button"
          className="min-h-14 px-3 text-lg text-white/80 underline-offset-4 hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-sidebar-ring"
          onClick={() => {
            localStorage.setItem(CLAVE_WHATSAPP_LUEGO, String(Date.now()));
            setVisible(false);
          }}
        >
          Ahora no
        </button>
      </form>
    </section>
  );
}
