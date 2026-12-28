import { Camera, CalendarCheck, QrCode, Wrench } from 'lucide-react';
import Link from 'next/link';
import { NombreTaller } from '@/components/nombre-taller';
import { DatosTaller } from '@/components/inicio/datos-taller';
import { PlacaDePortada } from './placa-de-portada';
import { buttonVariants } from '@/components/ui/button';
import { MarcaVisualTaller } from '@/components/marca-visual-taller';

const PASOS = [
  {
    icono: CalendarCheck,
    titulo: 'Reserva tu turno',
    texto: 'Escoge el servicio y la hora desde el celular. Sin llamadas ni filas.',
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
    texto: 'Pagas con Bre-B desde el mismo enlace y recoges tu vehículo firmando la entrega.',
  },
] as const;

export function PortadaTaller() {
  return (
    <MarcaVisualTaller>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-20 px-6 py-12 md:py-20">
        <section className="flex flex-col gap-12 md:flex-row md:items-center md:justify-between">
          <div className="max-w-xl">
            <p className="font-heading text-xl font-semibold text-muted-foreground">
              <NombreTaller />
            </p>
            <h1 className="mt-3 font-heading text-5xl leading-[1.05] font-bold text-balance md:text-7xl">
              Tu vehículo en el taller, paso a paso
            </h1>
            <p className="mt-5 text-lg text-pretty text-muted-foreground">
              Mantenimiento y reparación de vehículos. Sabes qué le hacemos, cuánto cuesta y cuándo
              queda listo, desde tu celular.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/reservar" className={buttonVariants({ size: 'lg' })}>
                Reservar turno
              </Link>
              <Link href="/mi-moto" className={buttonVariants({ size: 'lg', variant: 'outline' })}>
                Ver mi vehículo
              </Link>
            </div>
          </div>
          <PlacaDePortada />
        </section>

        <section aria-labelledby="como-funciona" className="flex flex-col gap-8">
          <h2 id="como-funciona" className="font-heading text-3xl font-bold md:text-4xl">
            Así trabajamos
          </h2>
          <ol className="grid gap-6 sm:grid-cols-2">
            {PASOS.map(({ icono: Icono, titulo, texto }, i) => (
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
        </section>

        <DatosTaller />

        <footer className="flex flex-wrap items-center justify-between gap-4 border-t pt-6 text-sm text-muted-foreground">
          <span>
            <NombreTaller /> · con TallerLab
          </span>
          <nav aria-label="Enlaces" className="flex gap-5">
            <Link href="/privacidad" className="hover:text-foreground">
              Privacidad
            </Link>
            <Link href="/taller" className="hover:text-foreground">
              Entrar al taller
            </Link>
          </nav>
        </footer>
      </main>
    </MarcaVisualTaller>
  );
}
