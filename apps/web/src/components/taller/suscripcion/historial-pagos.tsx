'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';
import { fechaLarga, historialSchema, pesos, type Historial } from './esquemas';

const ESTADOS = {
  APROBADO: 'Aprobado',
  PENDIENTE: 'Pendiente',
  RECHAZADO: 'Rechazado',
  FALLIDO: 'Fallido',
} as const;

export function HistorialPagos() {
  const { api } = useSesion();
  const [abierto, setAbierto] = useState(false);
  const [historial, setHistorial] = useState<Historial | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');

  async function cargar(cursor?: string) {
    setCargando(true);
    setError('');
    try {
      const ruta = cursor
        ? `/cobros/historial?cursor=${encodeURIComponent(cursor)}`
        : '/cobros/historial';
      const pagina = await api(ruta, historialSchema);
      setHistorial((actual) =>
        actual && cursor
          ? {
              cobros: [...actual.cobros, ...pagina.cobros],
              siguienteCursor: pagina.siguienteCursor,
            }
          : pagina,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el historial.');
    } finally {
      setCargando(false);
    }
  }

  return (
    <section
      className="rounded-lg border border-border bg-card p-4 md:p-5"
      aria-labelledby="historial-titulo"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="historial-titulo" className="font-heading text-lg font-semibold">
          Historial de pagos
        </h2>
        <Button
          type="button"
          variant="outline"
          disabled={cargando}
          onClick={() => {
            if (!historial) void cargar();
            setAbierto((valor) => !valor);
          }}
        >
          {cargando ? 'Cargando…' : abierto ? 'Ocultar historial' : 'Ver historial'}
        </Button>
      </div>
      {abierto && (
        <div className="mt-4 grid gap-3">
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {historial?.cobros.length === 0 && !cargando && (
            <p className="text-sm text-muted-foreground">Todavía no hay pagos registrados.</p>
          )}
          {historial?.cobros.map((pago) => (
            <article
              key={pago.bill}
              className="grid gap-1 rounded-md bg-muted/50 p-3 text-sm sm:grid-cols-[1fr_auto]"
            >
              <div>
                <p className="font-medium">
                  {pago.planNombre} · {pesos(pago.valorCop)}
                </p>
                <p className="text-muted-foreground">
                  Factura {pago.bill} · {fechaLarga(pago.creadoEn)}
                </p>
                {pago.periodo && (
                  <p className="text-muted-foreground">
                    Cobertura: {fechaLarga(pago.periodo.inicio)} – {fechaLarga(pago.periodo.fin)}
                  </p>
                )}
              </div>
              <span className="font-medium">{ESTADOS[pago.estado]}</span>
            </article>
          ))}
          {historial?.siguienteCursor && (
            <Button
              type="button"
              variant="outline"
              disabled={cargando}
              onClick={() => void cargar(historial.siguienteCursor ?? undefined)}
            >
              {cargando ? 'Cargando…' : 'Mostrar pagos anteriores'}
            </Button>
          )}
        </div>
      )}
    </section>
  );
}
