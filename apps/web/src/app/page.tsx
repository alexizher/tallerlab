import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Suspense } from 'react';
import { Landing } from '@/components/inicio/landing';
import { PortadaTaller } from '@/components/inicio/portada-taller';
import { esDominioRaiz } from '@/lib/proxy-api';
import { URL_TALLERLAB } from '@/lib/sitio-publico';
import { leerCatalogoPublico } from '@/lib/catalogo-publico';

const titulo = 'Software para talleres de motos y carros | TallerLab';
const RESUMEN =
  'Recibe con fotos y firma, manda la cotización por un enlace y registra los pagos en la misma orden.';

function describir(diasPrueba: number | undefined): string {
  if (diasPrueba === undefined) return RESUMEN;
  return diasPrueba > 0
    ? `${RESUMEN} Prueba ${diasPrueba} días gratis, sin tarjeta.`
    : `${RESUMEN} Activa el taller con la suscripción mensual.`;
}

async function esPortadaPublica() {
  return esDominioRaiz((await headers()).get('host'), process.env.DOMINIO_BASE);
}

export async function generateMetadata(): Promise<Metadata> {
  if (!(await esPortadaPublica())) return {};

  const descripcion = describir((await leerCatalogoPublico())?.prueba.dias);
  return {
    title: { absolute: titulo },
    description: descripcion,
    alternates: { canonical: URL_TALLERLAB },
    openGraph: {
      type: 'website',
      locale: 'es_CO',
      siteName: 'TallerLab',
      title: titulo,
      description: descripcion,
      url: URL_TALLERLAB,
      images: [
        {
          url: `${URL_TALLERLAB}/tallerlab-og.png`,
          width: 1200,
          height: 630,
          alt: 'TallerLab · Software para talleres de motos y carros',
        },
      ],
    },
    twitter: { card: 'summary_large_image', title: titulo, description: descripcion },
  };
}

async function PortadaPorHost() {
  if (!(await esPortadaPublica())) return <PortadaTaller />;
  return <Landing catalogo={await leerCatalogoPublico()} />;
}

export default function Inicio() {
  return (
    <Suspense>
      <PortadaPorHost />
    </Suspense>
  );
}
