'use client';

import { type ConfiguracionTaller, configuracionTaller, type Horario } from '@tallerlab/contracts';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { HORARIO_SUGERIDO } from '@/lib/primeros-pasos';
import { useSesion } from '@/lib/sesion';
import { Aviso, type Mensaje, textoError } from './campo';

const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

/** Lee los turnos escritos en 24 h, separados por comas o espacios. */
export function leerTurnos(texto: string): string[] {
  return [
    ...new Set(
      texto
        .split(/[,;\s]+/)
        .filter(Boolean)
        .map((t) => {
          const [h = '', m = '00'] = t.split(':');
          return `${h.padStart(2, '0')}:${m.padEnd(2, '0')}`;
        }),
    ),
  ].sort();
}

interface Props {
  readonly configuracion: ConfiguracionTaller;
  readonly alCambiar: (c: ConfiguracionTaller) => void;
}

export function HorarioTaller({ configuracion, alCambiar }: Props) {
  const { api } = useSesion();
  const [horario, setHorario] = useState<Horario>(configuracion.horario ?? HORARIO_SUGERIDO);
  const [mensaje, setMensaje] = useState<Mensaje>(null);
  const [turnos, setTurnos] = useState<Readonly<Record<number, string>>>(() =>
    Object.fromEntries(
      (configuracion.horario ?? []).map((d) => [
        d.dia,
        'turnos' in d && d.turnos ? d.turnos.join(', ') : '',
      ]),
    ),
  );

  function cambiarDia(dia: number, cambio: { cerrado: true } | { abre: string; cierra: string }) {
    setHorario((actual) => actual.map((d) => (d.dia === dia ? { dia, ...cambio } : d)));
  }

  async function guardar() {
    try {
      alCambiar(
        await api('/configuracion/horario', configuracionTaller, {
          metodo: 'PUT',
          cuerpo: {
            horario: horario.map((d) => {
              const lista = leerTurnos(turnos[d.dia] ?? '');
              return 'cerrado' in d || lista.length === 0 ? d : { ...d, turnos: lista };
            }),
          },
        }),
      );
      setMensaje({ tipo: 'ok', texto: 'Horario guardado' });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    }
  }

  return (
    <section aria-labelledby="titulo-horario" className="flex max-w-lg flex-col gap-4">
      <h2 id="titulo-horario" className="font-heading text-2xl font-bold">
        Horario
      </h2>
      {!configuracion.horario && (
        <p className="rounded-lg bg-accent p-3 font-medium">
          Este horario es una propuesta y no está guardado. Ajústalo y toca Guardar horario.
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        En Turnos escribe las horas en que recibes vehículos, por ejemplo 08:30, 10:30, 13:30. El
        cliente solo podrá escoger esas. Si lo dejas vacío, se ofrece una hora cada 30 minutos.
      </p>
      <div className="flex flex-col gap-2">
        {horario.map((d) => {
          const cerrado = 'cerrado' in d;
          return (
            <div
              key={d.dia}
              className="grid grid-cols-2 items-center gap-x-3 gap-y-2 border-t pt-3 sm:grid-cols-[6.5rem_auto_1fr_1fr] sm:gap-3 sm:border-0 sm:pt-0"
            >
              <span className="font-medium">{DIAS[d.dia]}</span>
              <label className="flex min-h-11 items-center gap-1.5 justify-self-end text-sm sm:min-h-0 sm:justify-self-auto">
                <input
                  type="checkbox"
                  checked={!cerrado}
                  onChange={(e) =>
                    cambiarDia(
                      d.dia,
                      e.target.checked ? { abre: '08:00', cierra: '18:00' } : { cerrado: true },
                    )
                  }
                />
                Abre
              </label>
              {cerrado ? (
                <span className="col-span-2 text-sm text-muted-foreground">Cerrado</span>
              ) : (
                <>
                  <Input
                    type="time"
                    aria-label={`${DIAS[d.dia]}: abre`}
                    value={d.abre}
                    onChange={(e) => cambiarDia(d.dia, { abre: e.target.value, cierra: d.cierra })}
                  />
                  <Input
                    type="time"
                    aria-label={`${DIAS[d.dia]}: cierra`}
                    value={d.cierra}
                    onChange={(e) => cambiarDia(d.dia, { abre: d.abre, cierra: e.target.value })}
                  />
                  <Input
                    className="col-span-2 sm:col-span-3 sm:col-start-2"
                    aria-label={`${DIAS[d.dia]}: turnos`}
                    placeholder="Turnos: 08:30, 10:30, 13:30"
                    value={turnos[d.dia] ?? ''}
                    onChange={(e) => setTurnos((t) => ({ ...t, [d.dia]: e.target.value }))}
                  />
                </>
              )}
            </div>
          );
        })}
      </div>
      <Button type="button" className="self-start" onClick={() => void guardar()}>
        Guardar horario
      </Button>
      <Aviso mensaje={mensaje} />
    </section>
  );
}
