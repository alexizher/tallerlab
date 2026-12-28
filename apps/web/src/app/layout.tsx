import type { Metadata, Viewport } from 'next';
import { Barlow, Barlow_Condensed } from 'next/font/google';
import { Suspense } from 'react';
import { AvisoIniciando } from '@/components/aviso-iniciando';
import { RegisterServiceWorker } from '@/components/register-service-worker';
import { RegistroInteracciones } from '@/components/registro-interacciones';
import { SugerirApp } from '@/components/sugerir-app';
import { ProveedorSesion } from '@/lib/sesion';
import './globals.css';

const barlow = Barlow({
  variable: '--font-barlow',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
});

const barlowCondensed = Barlow_Condensed({
  variable: '--font-barlow-condensed',
  subsets: ['latin'],
  weight: ['500', '600', '700'],
});

export const metadata: Metadata = {
  title: { default: 'TallerLab', template: '%s | TallerLab' },
  description: 'Reserva tu turno y sigue el mantenimiento de tu vehículo en tu taller.',
  applicationName: 'TallerLab',
  appleWebApp: { capable: true, title: 'TallerLab', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  themeColor: '#1b2228',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="es-CO" className={`${barlow.variable} ${barlowCondensed.variable} h-full`}>
      <body className="flex min-h-full flex-col antialiased">
        <ProveedorSesion>{children}</ProveedorSesion>
        <Suspense fallback={null}>
          <RegistroInteracciones />
        </Suspense>
        <RegisterServiceWorker />
        <SugerirApp />
        <AvisoIniciando />
      </body>
    </html>
  );
}
