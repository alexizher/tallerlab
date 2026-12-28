'use client';

import { canalesAviso, type CanalesAviso, perfilCliente } from '@tallerlab/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Campo } from '@/components/configuracion/campo';
import { Button, buttonVariants } from '@/components/ui/button';
import { necesitaAyudaAvisos } from '@/lib/canales-disponibles';
import {
  crearSuscripcionSimulada,
  pushSimuladoActivo,
  recordarPushSimulado,
} from '@/lib/push-simulado';
import { useSesion } from '@/lib/sesion';

type EstadoPush = 'no-disponible' | 'inactivo' | 'activo';

export function Avisos({ placa }: { placa: string | null }) {
  const { api } = useSesion();
  const [canales, setCanales] = useState<CanalesAviso | null>(null);
  const [push, setPush] = useState<EstadoPush>('no-disponible');
  const [telefono, setTelefono] = useState<string | null>(null);
  const [falloCarga, setFalloCarga] = useState(false);
  const [mensaje, setMensaje] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      api('/notificaciones/canales', canalesAviso),
      api('/clientes/yo', perfilCliente),
    ]).then(
      ([c, perfil]) => {
        setCanales(c);
        setTelefono(perfil.telefono);
        if (!c.pushClavePublica) return;
        setPush(pushSimuladoActivo(window.localStorage) ? 'activo' : 'inactivo');
      },
      () => setFalloCarga(true),
    );
  }, [api]);

  async function activarPush() {
    if (!canales?.pushClavePublica) return;
    try {
      const suscripcion = crearSuscripcionSimulada(() => window.crypto.randomUUID());
      await api('/notificaciones/push/suscripciones', z.null(), {
        metodo: 'POST',
        cuerpo: suscripcion,
      });
      recordarPushSimulado(window.localStorage, suscripcion.endpoint);
      setPush('activo');
    } catch {
      setMensaje('No se pudieron activar los avisos en este celular.');
    }
  }

  async function guardarTelefono(formulario: FormData) {
    try {
      const perfil = await api('/clientes/yo', perfilCliente, {
        metodo: 'PATCH',
        cuerpo: { telefono: String(formulario.get('telefono')) },
      });
      setTelefono(perfil.telefono);
      setMensaje(null);
    } catch (e) {
      setMensaje(e instanceof Error ? e.message : 'Revisa el número');
    }
  }

  if (!canales)
    return (
      <section className="rounded-xl bg-card p-5" aria-label="Avisos de tu vehículo">
        <p role="status">
          {falloCarga
            ? 'No pudimos consultar tus canales de avisos. Tu reserva y el avance del servicio siguen disponibles en tu cuenta. Vuelve a intentarlo al abrir esta página.'
            : 'Consultando cómo recibir tus avisos…'}
        </p>
      </section>
    );
  const textoWhatsApp = encodeURIComponent(
    `Hola, soy ${placa ?? 'cliente'} y quiero recibir los avisos de mi vehículo`,
  );

  return (
    <section className="flex flex-col gap-4 rounded-xl bg-card p-5">
      <div>
        <h2 className="font-heading text-xl font-semibold">Avisos de tu vehículo</h2>
        <p className="text-sm text-muted-foreground">
          Puedes elegir los canales disponibles en tu perfil y activarlos aquí.
        </p>
      </div>
      {necesitaAyudaAvisos(push, canales.whatsappNumero) && (
        <p role="status" className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">
          En este navegador no hay un canal de avisos por celular activo. Los avisos por correo
          llegan al correo de tu cuenta si están habilitados. Para recibir notificaciones en el
          celular, instala TallerLab y permite las notificaciones del navegador; también puedes
          agregar tu WhatsApp desde{' '}
          <Link href="/mi-moto/perfil" className="underline">
            tu perfil
          </Link>
          . Tu reserva y el avance del servicio siempre están disponibles aquí.
        </p>
      )}
      {push !== 'no-disponible' && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p>
            <span className="block font-medium">En este celular</span>
            <span className="block text-sm text-muted-foreground">
              {push === 'activo' ? 'Activados.' : 'Te llegan aunque no tengas la app abierta.'}
            </span>
          </p>
          {push === 'inactivo' && (
            <Button onClick={() => void activarPush()}>Activar avisos</Button>
          )}
        </div>
      )}
      {canales.whatsappNumero &&
        (telefono ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p>
              <span className="block font-medium">Por WhatsApp</span>
              <span className="block text-sm text-muted-foreground">
                Escríbenos una vez y durante 24 horas te avisamos por ahí. Cada mensaje tuyo renueva
                el plazo.
              </span>
            </p>
            <a
              href={`https://wa.me/${canales.whatsappNumero}?text=${textoWhatsApp}`}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: 'outline' })}
            >
              Escribir al taller
            </a>
          </div>
        ) : (
          <form action={guardarTelefono} className="flex flex-col gap-2">
            <Campo
              etiqueta="Tu celular, para avisos por WhatsApp"
              name="telefono"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="301 234 5678"
              required
            />
            <Button type="submit" variant="outline" className="self-start">
              Guardar celular
            </Button>
          </form>
        ))}
      {mensaje && (
        <p role="alert" className="text-sm text-destructive">
          {mensaje}
        </p>
      )}
    </section>
  );
}
