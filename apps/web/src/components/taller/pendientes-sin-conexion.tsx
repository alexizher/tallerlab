'use client';

import { CloudOff } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { useCola } from '@/lib/cola';

function suscribirRed(aviso: () => void) {
  window.addEventListener('online', aviso);
  window.addEventListener('offline', aviso);
  return () => {
    window.removeEventListener('online', aviso);
    window.removeEventListener('offline', aviso);
  };
}

/** Avisa cuando la tablet no tiene red y muestra lo que falta por enviar. */
export function PendientesSinConexion() {
  const { pendientes, reintentar, descartar } = useCola();
  const enLinea = useSyncExternalStore(
    suscribirRed,
    () => navigator.onLine,
    () => true,
  );
  const enEspera = pendientes.filter((p) => !p.error);
  const rechazados = pendientes.filter((p) => p.error);

  if (enLinea && pendientes.length === 0) return null;

  return (
    <section
      aria-label="Cambios sin enviar"
      className="mb-4 flex flex-col gap-3 rounded-lg border-l-4 border-estado-espera bg-card p-4"
    >
      <div role="status" className="flex flex-wrap items-center gap-3">
        <CloudOff aria-hidden className="size-5 shrink-0" />
        <p className="font-medium">
          {!enLinea && 'Sin conexión. '}
          {enEspera.length === 1 && '1 cambio sin enviar.'}
          {enEspera.length > 1 && `${enEspera.length} cambios sin enviar.`}
          {enEspera.length > 0 && ' Se envían solos cuando vuelva la red.'}
          {enEspera.length === 0 && !enLinea && 'Lo que guardes se envía cuando vuelva la red.'}
        </p>
        {enEspera.length > 0 && enLinea && (
          <Button variant="outline" size="sm" onClick={reintentar}>
            Reintentar ahora
          </Button>
        )}
      </div>
      {enEspera.length > 0 && (
        <ul className="ml-8 list-disc text-sm text-muted-foreground">
          {enEspera.map((p) => (
            <li key={p.id}>{p.descripcion}</li>
          ))}
        </ul>
      )}
      {rechazados.map((p) => (
        <div key={p.id} role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          <p className="text-destructive">
            No se guardó {p.descripcion}. {p.error}
          </p>
          <Button variant="outline" size="sm" onClick={() => descartar(p.id)}>
            Entendido
          </Button>
        </div>
      ))}
    </section>
  );
}
