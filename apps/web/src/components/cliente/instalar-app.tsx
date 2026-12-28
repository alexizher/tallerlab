'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';

export function InstalarApp() {
  const [instalada, setInstalada] = useState(false);

  useEffect(() => {
    const modo = window.matchMedia('(display-mode: standalone)');
    const revisar = () =>
      setInstalada(modo.matches || ('standalone' in navigator && navigator.standalone === true));
    const confirmarInstalada = () => setInstalada(true);
    revisar();
    modo.addEventListener('change', revisar);
    window.addEventListener('appinstalled', confirmarInstalada);
    return () => {
      modo.removeEventListener('change', revisar);
      window.removeEventListener('appinstalled', confirmarInstalada);
    };
  }, []);

  if (instalada) return null;

  return (
    <section className="flex flex-col items-start gap-3 rounded-xl bg-card p-5 lg:col-span-2">
      <h2 className="font-heading text-xl font-semibold">Instala TallerLab</h2>
      <p className="text-sm text-muted-foreground">
        Añade un acceso en tu pantalla de inicio para volver fácilmente a tus vehículos y reservas.
      </p>
      <Button onClick={() => window.dispatchEvent(new Event('tallerlab:instalar'))}>
        Instalar aplicación
      </Button>
      <p className="text-sm text-muted-foreground">
        Si el navegador no ofrece instalación directa, el botón muestra los pasos disponibles.
      </p>
    </section>
  );
}
