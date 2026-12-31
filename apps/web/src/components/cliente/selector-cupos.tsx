'use client';

import {
  type Cupo,
  cupo,
  type DiaCerrado,
  diaCerrado,
  type PaqueteServicio,
  paqueteServicio,
} from '@tallerlab/contracts';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { formatoDia, formatoHora, hoyColombia, sumarDias } from '@/lib/fechas';
import { formatoPesos, textoDuracion } from '@/lib/formato';
import { origenDeEnlace, pendienteGuardada } from '@/lib/reserva-pendiente';
import { useSesion } from '@/lib/sesion';
import { useTaller } from '@/lib/taller';
import { Button } from '@/components/ui/button';
import { CalendarioMes } from './calendario-mes';
import { ConfirmarReserva } from './confirmar-reserva';
import { cn } from '@/lib/utils';

/** Lo mismo que reserva la API sin paquete (agenda/domain/reserva.ts). */
const MINUTOS_REVISION = 60;

/** Hasta dónde se puede reservar. La consulta de días libres acepta hasta 62 días. */
const HORIZONTE_DIAS = 45;

/** Revisión: el cliente no sabe qué tiene la moto y reserva sin paquete. */
type Servicio = { tipo: 'revision' } | { tipo: 'paquete'; paquete: PaqueteServicio };
const REVISION: Servicio = { tipo: 'revision' };
const paqueteDe = (s: Servicio): PaqueteServicio | null =>
  s.tipo === 'paquete' ? s.paquete : null;

export function SelectorCupos() {
  const { api } = useSesion();
  const taller = useTaller();
  const parametros = useSearchParams();
  const motoInicial = parametros.get('moto');
  const [pendiente] = useState(() => (typeof window === 'undefined' ? null : pendienteGuardada()));
  const origen = pendiente?.origen ?? origenDeEnlace(parametros.get('origen'));
  const [paquetes, setPaquetes] = useState<readonly PaqueteServicio[] | null>(null);
  const [servicio, setServicio] = useState<Servicio | null>(null);
  const [fecha, setFecha] = useState(() => pendiente?.fecha ?? sumarDias(hoyColombia(), 1));
  const [cupos, setCupos] = useState<readonly Cupo[] | null>(null);
  const [elegido, setElegido] = useState<Cupo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sinServicios, setSinServicios] = useState(false);
  const [intento, setIntento] = useState(0);
  const [motivo, setMotivo] = useState(() => pendiente?.motivo ?? '');
  const [cerrados, setCerrados] = useState<ReadonlyMap<string, string>>(new Map());
  const [disponibles, setDisponibles] = useState<ReadonlySet<string> | null>(null);
  const [hoy] = useState(hoyColombia);
  const ultimoDia = sumarDias(hoy, HORIZONTE_DIAS);
  const [mes, setMes] = useState(() => fecha.slice(0, 7));

  useEffect(() => {
    api(`/dias-cerrados?desde=${hoy}&hasta=${ultimoDia}`, z.array(diaCerrado)).then(
      (lista: readonly DiaCerrado[]) => setCerrados(new Map(lista.map((d) => [d.fecha, d.motivo]))),
      // Sin la lista igual funciona: un día cerrado no trae horas libres.
      () => undefined,
    );
  }, [api, hoy, ultimoDia]);

  useEffect(() => {
    if (!servicio) return;
    let vigente = true;
    const paquete = paqueteDe(servicio);
    const consulta = new URLSearchParams({
      desde: hoy,
      hasta: ultimoDia,
      ...(paquete ? { paqueteId: paquete.id } : {}),
    });
    api(`/reservas/dias-disponibles?${consulta}`, z.array(z.string())).then(
      (lista) => {
        if (!vigente) return;
        const libres = new Set(lista);
        setDisponibles(libres);
        // Arranca en el primer día con horas: mañana puede ser domingo, festivo o estar lleno.
        const primero = lista[0];
        if (primero && !libres.has(fecha) && !pendiente) {
          setFecha(primero);
          setMes(primero.slice(0, 7));
          setCupos(null);
        }
      },
      () => vigente && setDisponibles(null),
    );
    return () => {
      vigente = false;
    };
    // fecha no va: solo se corrige al cambiar de servicio.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, servicio, hoy, ultimoDia, pendiente]);
  const motivoCerrado = cerrados.get(fecha);

  useEffect(() => {
    api('/paquetes/publicos', z.array(paqueteServicio)).then(
      (lista) => {
        setPaquetes(lista);
        setSinServicios(false);
        if (!pendiente) return;
        const paquete = lista.find((p) => p.id === pendiente.paqueteId);
        setServicio(paquete ? { tipo: 'paquete', paquete } : REVISION);
      },
      () => setSinServicios(true),
    );
  }, [api, pendiente, intento]);

  useEffect(() => {
    if (!servicio) return;
    let vigente = true;
    const paquete = paqueteDe(servicio);
    const consulta = new URLSearchParams({ fecha, ...(paquete ? { paqueteId: paquete.id } : {}) });
    api(`/reservas/disponibilidad?${consulta}`, z.array(cupo)).then(
      (lista) => {
        if (!vigente) return;
        setCupos(lista);
        setError(null);
        // Vuelve de entrar: si la hora sigue libre, queda escogida.
        setElegido((actual) => actual ?? lista.find((c) => c.inicio === pendiente?.inicio) ?? null);
      },
      (e: unknown) => {
        if (!vigente) return;
        setCupos([]);
        setError(e instanceof Error ? e.message : 'No se pudo consultar');
      },
    );
    return () => {
      vigente = false;
    };
  }, [api, servicio, fecha, pendiente]);

  const alFallar = useCallback((mensaje: string) => {
    setError(mensaje);
    setElegido(null);
    setCupos(null);
  }, []);

  return (
    <div className="grid min-w-0 gap-8 lg:grid-cols-2">
      <div className="lg:col-span-2">
        <h1 className="font-heading text-3xl font-bold">Reservar turno</h1>
        {taller && (
          <p className="text-muted-foreground">
            En {taller.nombre}
            {taller.direccion && `, ${taller.direccion}`}
          </p>
        )}
      </div>
      <fieldset className="flex min-w-0 flex-col gap-2 lg:col-span-2">
        <legend className="mb-2 font-heading text-xl font-semibold">Servicio</legend>
        <label className="flex cursor-pointer items-start gap-3 rounded-lg bg-card p-4 has-[:checked]:ring-2 has-[:checked]:ring-primary">
          <input
            type="radio"
            name="paquete"
            className="mt-1"
            checked={servicio?.tipo === 'revision'}
            onChange={() => {
              setServicio(REVISION);
              setCupos(null);
              setElegido(null);
            }}
          />
          <span className="flex-1">
            <span className="block font-medium">Dejarlo con el mecánico</span>
            <span className="block text-sm text-muted-foreground">
              Para una falla, mantenimiento o diagnóstico. El mecánico lo revisa, te dice qué
              necesita y nada se cambia sin tu aprobación. Aparta {textoDuracion(MINUTOS_REVISION)}.
            </span>
          </span>
        </label>
        {servicio?.tipo === 'revision' && (
          <label className="flex flex-col gap-1 text-sm">
            ¿Qué le pasa o qué quieres que le hagan? (opcional)
            <textarea
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              maxLength={500}
              rows={2}
              placeholder="Suena al frenar, o mantenimiento de los 10.000 km"
              className="rounded-md border bg-background px-3 py-2"
            />
          </label>
        )}
        {sinServicios && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-card p-4">
            <p className="min-w-56 flex-1">
              No pudimos traer la lista de precios. Puede ser tu internet. Vuelve a intentar, o
              escoge &quot;Dejarlo con el mecánico&quot; y sigue con tu reserva.
            </p>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 px-4 text-base"
              onClick={() => setIntento((n) => n + 1)}
            >
              Volver a intentar
            </Button>
          </div>
        )}
        {paquetes?.map((p) => (
          <label
            key={p.id}
            className={cn(
              'flex cursor-pointer items-start gap-3 rounded-lg bg-card p-4 has-[:checked]:ring-2 has-[:checked]:ring-primary',
            )}
          >
            <input
              type="radio"
              name="paquete"
              className="mt-1"
              checked={servicio?.tipo === 'paquete' && servicio.paquete.id === p.id}
              onChange={() => {
                setServicio({ tipo: 'paquete', paquete: p });
                setCupos(null);
                setElegido(null);
              }}
            />
            <span className="flex-1">
              <span className="flex justify-between gap-2 font-medium">
                {p.nombre}
                <span className="tabular-nums">{formatoPesos(p.precioManoObra)}</span>
              </span>
              {p.descripcion && (
                <span className="block text-sm text-muted-foreground">{p.descripcion}</span>
              )}
              <span className="block text-sm text-muted-foreground">
                Dura más o menos {textoDuracion(p.minutosEstimados)}
              </span>
            </span>
          </label>
        ))}
      </fieldset>

      {servicio && (
        <fieldset className="flex min-w-0 flex-col gap-3 lg:row-start-3">
          <legend className="mb-2 font-heading text-xl font-semibold">Día</legend>
          <CalendarioMes
            mes={mes}
            elegida={fecha}
            disponibles={disponibles}
            cerrados={cerrados}
            primerMes={hoy.slice(0, 7)}
            ultimoMes={ultimoDia.slice(0, 7)}
            alCambiarMes={setMes}
            alElegir={(dia) => {
              // El mismo día no vuelve a consultar: borrar los cupos dejaría la
              // pantalla en "Buscando horas…" sin respuesta.
              if (dia === fecha) return;
              setFecha(dia);
              setCupos(null);
              setElegido(null);
            }}
          />
          <p className="text-muted-foreground first-letter:uppercase">{formatoDia(fecha)}</p>
          {motivoCerrado ? (
            <p>Cerrado ({motivoCerrado}). Escoge otro día.</p>
          ) : !cupos ? (
            <p className="text-muted-foreground">Buscando horas…</p>
          ) : cupos.length === 0 ? (
            !error && <p>No quedan horas este día. Prueba otro.</p>
          ) : (
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {cupos.map((c) => (
                <button
                  key={c.inicio}
                  type="button"
                  aria-pressed={elegido?.inicio === c.inicio}
                  onClick={() => setElegido(c)}
                  className={cn(
                    'rounded-lg bg-card py-3 font-medium tabular-nums',
                    elegido?.inicio === c.inicio && 'bg-primary text-primary-foreground',
                  )}
                >
                  {formatoHora(c.inicio)}
                </button>
              ))}
            </div>
          )}
        </fieldset>
      )}

      {error && (
        <p role="alert" className="text-destructive lg:col-span-2">
          {error}
        </p>
      )}
      {elegido && servicio && (
        <div className="lg:col-start-2 lg:row-start-3">
          <ConfirmarReserva
            paquete={paqueteDe(servicio)}
            motivo={servicio.tipo === 'revision' ? motivo : ''}
            fecha={fecha}
            cupo={elegido}
            motoInicial={motoInicial}
            origen={origen}
            alFallar={alFallar}
          />
        </div>
      )}
    </div>
  );
}
