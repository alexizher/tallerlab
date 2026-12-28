'use client';

import { resumenPendientes, type ResumenPendientes } from '@tallerlab/contracts';
import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { useSesion } from '@/lib/sesion';
import { Button } from '@/components/ui/button';

async function insignia(total: number) {
  try {
    if (total > 0) await navigator.setAppBadge?.(total);
    else await navigator.clearAppBadge?.();
    return true;
  } catch {
    // El contador visible sigue disponible si el sistema rechaza la insignia.
    return false;
  }
}

export function CampanaPendientes() {
  const { api, estado } = useSesion();
  const cliente = estado.tipo === 'activa' && estado.sesion.usuario.rol === 'CLIENTE';
  const usuarioId = estado.tipo === 'activa' ? estado.sesion.usuario.id : null;
  const [carga, setCarga] = useState<{ usuarioId: string; datos: ResumenPendientes } | null>(null);
  const pendientes = carga?.usuarioId === usuarioId ? carga.datos : null;
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  useEffect(() => {
    if (!cliente || !usuarioId) {
      void insignia(0);
      return;
    }
    let vigente = true;
    let consultando = false;
    let repetir = false;
    const cargar = async () => {
      if (consultando) {
        repetir = true;
        return;
      }
      consultando = true;
      try {
        const datos = await api('/notificaciones/pendientes', resumenPendientes);
        if (vigente) {
          setCarga({ usuarioId, datos });
          setError(null);
          await insignia(datos.total);
        }
      } catch {
        if (vigente) setError('No pudimos actualizar tus pendientes.');
      } finally {
        consultando = false;
        if (repetir && vigente) {
          repetir = false;
          void cargar();
        }
      }
    };
    const siVisible = () => {
      if (document.visibilityState === 'visible') void cargar();
    };
    const mensaje = (e: MessageEvent<{ tipo?: string }>) => {
      if (e.data?.tipo === 'actualizar-avisos') void cargar();
    };
    void cargar();
    const intervalo = setInterval(siVisible, 15000);
    document.addEventListener('visibilitychange', siVisible);
    const alCambiar = () => void cargar();
    window.addEventListener('tallerlab:pendientes-cambiaron', alCambiar);
    navigator.serviceWorker?.addEventListener('message', mensaje);
    return () => {
      vigente = false;
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', siVisible);
      window.removeEventListener('tallerlab:pendientes-cambiaron', alCambiar);
      navigator.serviceWorker?.removeEventListener('message', mensaje);
    };
  }, [api, cliente, usuarioId, version]);

  async function leer() {
    if (!pendientes || leyendo) return;
    setLeyendo(true);
    try {
      await api('/notificaciones/pendientes/leidos', z.null(), {
        metodo: 'POST',
        cuerpo: { hasta: pendientes.hasta },
      });
      setVersion((v) => v + 1);
    } catch {
      setError('No pudimos marcar los avisos como leídos.');
    } finally {
      setLeyendo(false);
    }
  }
  if (!cliente) return null;
  return (
    <details className="relative">
      <summary
        aria-label={`Avisos${pendientes ? `: ${pendientes.total} ${pendientes.total === 1 ? 'pendiente' : 'pendientes'}` : ''}`}
        className="flex cursor-pointer list-none items-center gap-2 rounded-lg border px-3 py-2 text-sm"
      >
        <Bell aria-hidden className="size-4" />
        <span>Avisos</span>
        {pendientes && (
          <span className="rounded-full bg-primary px-2 text-primary-foreground">
            {pendientes.total}
          </span>
        )}
      </summary>
      <section
        aria-label="Acciones y avisos pendientes"
        className="absolute right-0 z-40 mt-2 flex max-h-[70vh] w-80 max-w-[calc(100vw-2rem)] flex-col gap-3 overflow-auto rounded-xl border bg-card p-4 shadow-xl"
      >
        {!pendientes && !error && <p role="status">Consultando pendientes…</p>}
        {error && <p role="status">{error}</p>}
        {pendientes?.total === 0 && <p>No tienes pendientes.</p>}
        <ul className="flex flex-col gap-3">
          {pendientes?.elementos.map((p) => (
            <li key={`${p.tipo}-${p.id}`}>
              <Link href={p.ruta} className="text-sm underline">
                {p.titulo}
              </Link>
            </li>
          ))}
        </ul>
        {pendientes?.elementos.some((p) => p.tipo === 'AVISO') && (
          <Button variant="outline" disabled={leyendo} onClick={() => void leer()}>
            Marcar avisos como leídos
          </Button>
        )}
      </section>
    </details>
  );
}
