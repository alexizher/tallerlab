'use client';

import { type Reserva, reserva } from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Placa } from '@/components/placa';
import { Button } from '@/components/ui/button';
import {
  fechaDe,
  formatoDia,
  formatoDiaCorto,
  formatoHora,
  hoyColombia,
  lunesDe,
  sumarDias,
} from '@/lib/fechas';
import { useSesion } from '@/lib/sesion';
import { cn } from '@/lib/utils';
import { EnlaceTelegram } from './enlace-telegram';

type Vista = 'dia' | 'semana';

export function CalendarioReservas() {
  const { api, estado } = useSesion();
  // El mecánico ve la agenda del día; agendar y cancelar es del mostrador.
  const puedeCancelar = estado.tipo === 'activa' && estado.sesion.usuario.rol !== 'MECANICO';
  const [vista, setVista] = useState<Vista>('dia');
  const [fecha, setFecha] = useState(hoyColombia);
  const [reservas, setReservas] = useState<readonly Reserva[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const dias =
    vista === 'dia' ? [fecha] : Array.from({ length: 7 }, (_, i) => sumarDias(lunesDe(fecha), i));
  const desde = dias[0]!;
  const hasta = dias.at(-1)!;

  const [version, setVersion] = useState(0);
  const cargar = () => setVersion((v) => v + 1);

  useEffect(() => {
    api(`/reservas?desde=${desde}&hasta=${hasta}`, z.array(reserva))
      .then((lista) => {
        setReservas(lista);
        setError(null);
      })
      .catch(() => setError('No se pudieron cargar las reservas.'));
  }, [api, desde, hasta, version]);

  async function cancelar(r: Reserva) {
    try {
      await api(`/reservas/${r.id}/cancelar`, z.null(), { metodo: 'POST' });
      cargar();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cancelar');
    }
  }

  const paso = vista === 'dia' ? 1 : 7;

  return (
    <section className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-bold">Reservas</h1>
          <p className="text-muted-foreground first-letter:uppercase">
            {vista === 'dia' ? formatoDia(fecha) : `Semana del ${formatoDia(desde)}`}
          </p>
        </div>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          <div
            role="group"
            aria-label="Vista"
            className="flex w-full rounded-lg bg-muted p-1 sm:w-auto"
          >
            {(['dia', 'semana'] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={vista === v}
                onClick={() => setVista(v)}
                className={cn(
                  'flex-1 rounded-md px-3 py-1.5 text-sm',
                  vista === v && 'bg-card font-medium shadow-sm',
                )}
              >
                {v === 'dia' ? 'Día' : 'Semana'}
              </button>
            ))}
          </div>
          <div className="grid w-full grid-cols-3 gap-2 sm:flex sm:w-auto">
            <Button variant="outline" onClick={() => setFecha(sumarDias(fecha, -paso))}>
              Anterior
            </Button>
            <Button variant="outline" onClick={() => setFecha(hoyColombia())}>
              Hoy
            </Button>
            <Button variant="outline" onClick={() => setFecha(sumarDias(fecha, paso))}>
              Siguiente
            </Button>
          </div>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {!reservas ? (
        <p className="text-muted-foreground">Cargando…</p>
      ) : (
        <div
          className={cn(
            'grid gap-4',
            vista === 'semana' &&
              'md:auto-cols-[minmax(12rem,1fr)] md:grid-flow-col md:overflow-x-auto md:pb-2',
          )}
        >
          {dias.map((dia) => {
            const delDia = reservas.filter((r) => fechaDe(r.inicio) === dia);
            return (
              <div key={dia} className="flex flex-col gap-2">
                {vista === 'semana' && (
                  <h2
                    className={cn(
                      'font-heading text-lg font-semibold first-letter:uppercase',
                      dia === hoyColombia() && 'text-primary',
                    )}
                  >
                    {formatoDiaCorto(dia)}
                  </h2>
                )}
                {delDia.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Sin reservas.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {delDia.map((r) => (
                      <li
                        key={r.id}
                        className={cn(
                          'flex gap-x-4 gap-y-2 rounded-lg bg-card p-3',
                          vista === 'semana' ? 'flex-col items-start' : 'flex-wrap items-center',
                          (r.estado === 'CANCELADA' || r.estado === 'NO_LLEGO') && 'opacity-55',
                        )}
                      >
                        <span className="font-heading text-xl font-semibold tabular-nums">
                          {formatoHora(r.inicio)}
                        </span>
                        <Placa placa={r.placa} />
                        <span
                          className={cn(
                            'min-w-0',
                            vista === 'dia' && 'basis-full sm:flex-1 sm:basis-0',
                          )}
                        >
                          <span className="block font-medium">{r.paquete}</span>
                          {r.motivo && (
                            <span className="block text-sm">&ldquo;{r.motivo}&rdquo;</span>
                          )}
                          <span className="block text-sm text-muted-foreground">
                            {r.bahia}, hasta las {formatoHora(r.fin)}
                            {r.origen === 'TELEGRAM' && ', por Telegram'}
                            {r.estado === 'ACTIVA' && r.confirmada && ', confirmó que viene'}
                            {r.estado === 'CANCELADA' && ', cancelada'}
                            {r.estado === 'NO_LLEGO' && ', no llegó'}
                          </span>
                        </span>
                        {r.estado === 'ACTIVA' && puedeCancelar && (
                          <Button variant="outline" size="sm" onClick={() => void cancelar(r)}>
                            Cancelar
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
      <EnlaceTelegram />
    </section>
  );
}
