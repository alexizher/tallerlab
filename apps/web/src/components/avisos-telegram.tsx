'use client';

import { enlaceTelegram, estadoTelegram } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';

export const RUTA_TELEGRAM = '/notificaciones/telegram';
const RUTA = RUTA_TELEGRAM;

/** En el perfil no ocupa espacio si la plataforma no tiene bot; `explicar` lo dice en su lugar. */
export function AvisosTelegram({ explicar = false }: { readonly explicar?: boolean }) {
  const { api } = useSesion();
  const [estado, setEstado] = useState<z.infer<typeof estadoTelegram> | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let activo = true;
    function cargar() {
      api(RUTA, estadoTelegram).then(
        (datos) => {
          if (activo) setEstado(datos);
        },
        () => {
          if (activo) setError('No se pudo consultar Telegram.');
        },
      );
    }
    cargar();
    window.addEventListener('focus', cargar);
    window.addEventListener('pageshow', cargar);
    return () => {
      activo = false;
      window.removeEventListener('focus', cargar);
      window.removeEventListener('pageshow', cargar);
    };
  }, [api]);

  async function activar() {
    setOcupado(true);
    setError(null);
    try {
      const { url } = await api(`${RUTA}/vincular`, enlaceTelegram, { metodo: 'POST' });
      window.location.assign(url);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo abrir Telegram.');
    } finally {
      setOcupado(false);
    }
  }

  async function desactivar() {
    setOcupado(true);
    setError(null);
    try {
      await api(RUTA, z.null(), { metodo: 'DELETE' });
      setEstado((actual) => actual && { ...actual, vinculado: false });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron desactivar los avisos.');
    } finally {
      setOcupado(false);
    }
  }

  if (!explicar && (!estado || (!estado.disponible && !estado.vinculado))) return null;

  return (
    <section className="flex flex-col items-start gap-2 rounded-xl bg-card p-5">
      <h2 className="font-heading text-xl font-semibold">Telegram</h2>
      {error && <p role="alert">{error}</p>}
      {!estado && !error && <p className="text-muted-foreground">Consultando…</p>}
      {estado && !estado.disponible && !estado.vinculado && (
        <p className="text-muted-foreground">Telegram no está disponible en este momento.</p>
      )}
      {estado?.vinculado ? (
        <>
          <p role="status">Tu cuenta está vinculada a Telegram.</p>
          <Button
            type="button"
            variant="outline"
            disabled={ocupado}
            onClick={() => void desactivar()}
          >
            Desactivar avisos por Telegram
          </Button>
        </>
      ) : estado?.disponible ? (
        <>
          <p className="text-sm text-muted-foreground">
            Pulsa Iniciar en el chat del bot para confirmar la vinculación. El enlace vence en 10
            minutos.
          </p>
          <Button type="button" variant="outline" disabled={ocupado} onClick={() => void activar()}>
            Activar avisos por Telegram
          </Button>
        </>
      ) : null}
    </section>
  );
}
