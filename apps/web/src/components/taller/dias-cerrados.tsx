'use client';

import { type DiaCerrado, diaCerrado } from '@tallerlab/contracts';
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { formatoDia, hoyColombia, sumarDias } from '@/lib/fechas';
import { useSesion } from '@/lib/sesion';

/** Se muestra un año hacia adelante: alcanza para planear festivos y vacaciones. */
const DIAS_HACIA_ADELANTE = 365;
const campo = 'rounded-md border bg-background px-3 py-2';

export function DiasCerrados() {
  const { api } = useSesion();
  const [dias, setDias] = useState<readonly DiaCerrado[] | null>(null);
  const [fecha, setFecha] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(() => {
    const desde = hoyColombia();
    const hasta = sumarDias(desde, DIAS_HACIA_ADELANTE);
    api(`/dias-cerrados?desde=${desde}&hasta=${hasta}`, z.array(diaCerrado)).then(setDias, () =>
      setError('No se pudieron cargar los días cerrados.'),
    );
  }, [api]);

  useEffect(cargar, [cargar]);

  async function cerrar(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api('/dias-cerrados', z.unknown(), {
        metodo: 'POST',
        cuerpo: { fecha, motivo: motivo.trim() },
      });
      setFecha('');
      setMotivo('');
      setError(null);
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cerrar el día.');
    }
  }

  async function abrir(dia: string) {
    try {
      await api(`/dias-cerrados/${dia}`, z.unknown(), { metodo: 'DELETE' });
      cargar();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo abrir el día.');
    }
  }

  const bloqueados = dias?.filter((d) => !d.fijo) ?? [];
  const fijos = dias?.filter((d) => d.fijo && d.motivo !== 'Domingo') ?? [];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-heading text-3xl font-semibold">Días cerrados</h1>
      <p className="text-muted-foreground">
        Los domingos y todos los festivos de Colombia, incluidos Semana Santa y los que se corren al
        lunes, se cierran solos. Aquí cierras otros días, como tus vacaciones. Ese día ningún
        cliente puede reservar.
      </p>

      <form onSubmit={(e) => void cerrar(e)} className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Fecha
          <input
            type="date"
            required
            min={hoyColombia()}
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className={campo}
          />
        </label>
        <label className="flex flex-1 flex-col gap-1 text-sm">
          Motivo
          <input
            required
            minLength={2}
            maxLength={100}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Vacaciones"
            className={campo}
          />
        </label>
        <Button type="submit">Cerrar ese día</Button>
      </form>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}

      <section className="flex flex-col gap-2">
        <h2 className="font-heading text-xl font-semibold">Cerrados por el taller</h2>
        {bloqueados.length === 0 ? (
          <p className="text-muted-foreground">Ninguno todavía.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {bloqueados.map((d) => (
              <li
                key={d.fecha}
                className="flex items-center justify-between gap-3 rounded-lg bg-card p-3"
              >
                <span>
                  <span className="block font-medium first-letter:uppercase">
                    {formatoDia(d.fecha)}
                  </span>
                  <span className="text-sm text-muted-foreground">{d.motivo}</span>
                </span>
                <Button variant="outline" size="sm" onClick={() => void abrir(d.fecha)}>
                  Abrir
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-heading text-xl font-semibold">Festivos del año</h2>
        <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
          {fijos.map((d) => (
            <li key={d.fecha}>
              <span className="first-letter:uppercase">{formatoDia(d.fecha)}</span>: {d.motivo}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
