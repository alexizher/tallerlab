import Link from 'next/link';
import { NombreTaller } from '@/components/nombre-taller';
import { DatosTaller } from '@/components/inicio/datos-taller';
import { PlacaDePortada } from './placa-de-portada';
import { AccionesPortada, AsiTrabajamos } from './presentacion-taller';
import { MarcaVisualTaller } from '@/components/marca-visual-taller';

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
            <AccionesPortada />
          </div>
          <PlacaDePortada />
        </section>

        <section aria-labelledby="como-funciona" className="flex flex-col gap-8">
          <h2 id="como-funciona" className="font-heading text-3xl font-bold md:text-4xl">
            Así trabajamos
          </h2>
          <AsiTrabajamos />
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
