'use client';

import { reservasTelegram } from '@tallerlab/contracts';
import Image from 'next/image';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { Button } from '@/components/ui/button';
import { RUTA_TELEGRAM } from '@/components/avisos-telegram';
import { useSesion } from '@/lib/sesion';

/** Tamaño del PNG: alcanza para imprimirlo en un aviso de mostrador. */
const LADO_QR = 1024;

/** Enlace y QR que el taller comparte para que sus clientes reserven desde Telegram. */
export function EnlaceTelegram() {
  const { api } = useSesion();
  const [datos, setDatos] = useState<z.infer<typeof reservasTelegram> | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    api(`${RUTA_TELEGRAM}/reservas`, reservasTelegram)
      .then(async (respuesta) => {
        const imagen =
          respuesta.url && (await QRCode.toDataURL(respuesta.url, { width: LADO_QR, margin: 4 }));
        if (!vigente) return;
        setDatos(respuesta);
        setQr(imagen);
      })
      .catch(() => {
        if (vigente) setAviso('No se pudo cargar el enlace de Telegram.');
      });
    return () => {
      vigente = false;
    };
  }, [api]);

  async function copiar(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setAviso('Enlace copiado.');
    } catch {
      setAviso('No se pudo copiar. Selecciona el enlace y cópialo a mano.');
    }
  }

  if (datos && !datos.disponible) return null;
  if (!datos && !aviso) return null;

  return (
    <section
      aria-labelledby="reservas-telegram"
      className="flex flex-col items-start gap-3 rounded-xl bg-card p-5"
    >
      <h2 id="reservas-telegram" className="font-heading text-xl font-semibold">
        Reservas por Telegram
      </h2>
      {datos?.url && (
        <>
          <p className="text-sm text-muted-foreground">
            Comparte este enlace o imprime el código. El cliente reserva en tu taller sin salir de
            Telegram.
          </p>
          <a href={datos.url} className="break-all text-primary underline">
            {datos.url}
          </a>
          {qr && (
            <Image
              src={qr}
              alt="Código QR para reservar por Telegram"
              width={192}
              height={192}
              unoptimized
              className="rounded-lg bg-white"
            />
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => void copiar(datos.url!)}>
              Copiar enlace
            </Button>
            {qr && (
              <a
                href={qr}
                download="reservas-telegram.png"
                className="inline-flex min-h-9 items-center px-3 text-sm text-primary underline"
              >
                Descargar el código QR
              </a>
            )}
          </div>
        </>
      )}
      {datos && !datos.url && (
        <p className="text-sm text-muted-foreground">
          La dirección web de tu taller es muy larga para un enlace de Telegram. Comparte la página
          de reservas de tu sitio.
        </p>
      )}
      {aviso && <p role="status">{aviso}</p>}
    </section>
  );
}
