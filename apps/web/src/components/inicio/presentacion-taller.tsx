'use client';

import type { VitrinaTaller } from '@tallerlab/contracts';
import { Camera, CalendarCheck, QrCode, Wrench } from 'lucide-react';
import Link from 'next/link';
import { buttonVariants } from '@/components/ui/button';
import { useTaller } from '@/lib/taller';

/** La portada solo promete lo que el taller ya tiene listo. */
export function textoReservar(taller: VitrinaTaller | null): string {
  if (!taller || taller.recibeReservas) return 'Reservar turno';
  return taller.whatsapp ? 'Pedir turno por WhatsApp' : 'Pedir turno';
}

export function AccionesPortada() {
  const taller = useTaller();
  return (
    <div className="mt-8 flex flex-wrap gap-3">
      <Link
        href="/reservar"
        className={buttonVariants({ size: 'lg', className: 'min-h-12 px-5 text-base' })}
      >
        {textoReservar(taller)}
      </Link>
      <Link
        href="/mi-moto"
        className={buttonVariants({
          size: 'lg',
          variant: 'outline',
          className: 'min-h-12 px-5 text-base',
        })}
      >
        Ver mi vehículo
      </Link>
    </div>
  );
}

function pasos(taller: VitrinaTaller | null) {
  return [
    !taller || taller.recibeReservas
      ? {
          icono: CalendarCheck,
          titulo: 'Reserva tu turno',
          texto: 'Escoge el servicio y la hora desde el celular. Sin llamadas ni filas.',
        }
      : {
          icono: CalendarCheck,
          titulo: 'Pide tu turno',
          texto: 'Escríbele al taller qué le pasa a tu vehículo y acuerden cuándo llevarlo.',
        },
    {
      icono: Wrench,
      titulo: 'Sigue el trabajo',
      texto: 'Te llega un enlace de tu vehículo: ves en qué etapa va, sin crear cuenta.',
    },
    {
      icono: Camera,
      titulo: 'Aprueba con foto',
      texto:
        'Si aparece un repuesto que no estaba en el servicio, te mostramos la foto y el precio. Solo se cambia lo que apruebes.',
    },
    {
      icono: QrCode,
      titulo: 'Paga y recoge',
      texto:
        !taller || taller.recibeBreb
          ? 'Pagas con Bre-B desde el mismo enlace y recoges tu vehículo firmando la entrega.'
          : 'Pagas en el taller y recoges tu vehículo firmando la entrega.',
    },
  ];
}

export function AsiTrabajamos() {
  const taller = useTaller();
  return (
    <ol className="grid gap-6 sm:grid-cols-2">
      {pasos(taller).map(({ icono: Icono, titulo, texto }, i) => (
        <li key={titulo} className="flex gap-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-grafito text-placa">
            <Icono aria-hidden className="size-5" />
          </span>
          <div className="flex flex-col gap-1">
            <h3 className="font-heading text-xl font-semibold">
              <span className="text-muted-foreground tabular-nums">{i + 1}. </span>
              {titulo}
            </h3>
            <p className="text-pretty text-muted-foreground">{texto}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
