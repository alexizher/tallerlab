'use client';

import {
  estadoPanelTaller,
  type ListadoPanelPlataforma,
  listadoPanelPlataforma,
} from '@tallerlab/contracts';
import { ArrowUpRight, RefreshCw } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ErrorApi, peticion } from '@/lib/api';
import { formatoPesos } from '@/lib/formato';
import { useNombresPlan } from './catalogo-contexto';
import { CLASE_SELECT, ESTADOS, FECHA, RUTA, textoError } from './comun';
import { DetalleTaller } from './detalle-taller';
import { EstadoTaller } from './estado-taller';
import { Paginacion } from '@/components/paginacion';
import { Resumen } from './resumen-plataforma';
import type { UbicacionPanel } from './ubicacion-panel';

/** Solo con la pestaña a la vista. */
const ACTUALIZAR_CADA_MS = 60_000;

const HORA = new Intl.DateTimeFormat('es-CO', { timeStyle: 'medium', timeZone: 'America/Bogota' });

export function Talleres({
  token,
  salir,
  ubicacion: { taller: seleccion, vista },
  ir,
}: {
  readonly token: string;
  readonly salir: () => void;
  readonly ubicacion: UbicacionPanel;
  readonly ir: (destino: Partial<UbicacionPanel>) => void;
}) {
  const [consulta, setConsulta] = useState({
    buscar: '',
    estado: '',
    personalizados: false,
    pagina: 1,
    automatica: false,
  });
  const [actualizadoEn, setActualizadoEn] = useState<Date | null>(null);
  const [actualizando, setActualizando] = useState(false);
  const [listado, setListado] = useState<ListadoPanelPlataforma | null>(null);
  const nombres = useNombresPlan();
  const [error, setError] = useState<string | null>(null);

  const manejar = useCallback(
    (fallo: unknown) => {
      if (fallo instanceof ErrorApi && fallo.status === 401) salir();
      else setError(textoError(fallo));
    },
    [salir],
  );

  useEffect(() => {
    let vigente = true;
    const parametros = new URLSearchParams({ pagina: String(consulta.pagina) });
    if (consulta.buscar) parametros.set('buscar', consulta.buscar);
    if (consulta.estado) parametros.set('estado', consulta.estado);
    if (consulta.personalizados) parametros.set('personalizados', 'true');
    peticion(`${RUTA}/talleres?${parametros}`, listadoPanelPlataforma, { token }).then(
      (datos) => {
        if (!vigente) return;
        setListado(datos);
        setActualizadoEn(new Date());
        setActualizando(false);
      },
      (fallo: unknown) => {
        if (!vigente) return;
        setActualizando(false);
        // Si falla sola, se queda la lista con su hora y se intenta al minuto siguiente.
        const vencida = fallo instanceof ErrorApi && fallo.status === 401;
        if (vencida || !consulta.automatica) manejar(fallo);
      },
    );
    return () => {
      vigente = false;
    };
  }, [consulta, manejar, token]);

  useEffect(() => {
    const reloj = setInterval(() => {
      if (!document.hidden) setConsulta((actual) => ({ ...actual, automatica: true }));
    }, ACTUALIZAR_CADA_MS);
    return () => clearInterval(reloj);
  }, []);

  // Al volver de un taller, el foco regresa a su fila.
  const abierto = useRef<string | null>(null);
  useEffect(() => {
    if (!seleccion && abierto.current)
      document.getElementById(`panel-abrir-${abierto.current}`)?.focus();
    abierto.current = seleccion;
  }, [seleccion]);

  function buscar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    setError(null);
    setListado(null);
    setConsulta({
      buscar: String(datos.get('buscar') ?? ''),
      estado: String(datos.get('estado') ?? ''),
      personalizados: datos.get('planes') === 'personalizados',
      pagina: 1,
      automatica: false,
    });
  }

  function recargar() {
    setError(null);
    setActualizando(true);
    setConsulta({ ...consulta, automatica: false });
  }

  function irAPagina(pagina: number) {
    setError(null);
    setListado(null);
    setConsulta({ ...consulta, pagina, automatica: false });
  }

  const refrescar = useCallback(
    () => setConsulta((actual) => ({ ...actual, automatica: true })),
    [],
  );

  return (
    <>
      {seleccion && (
        <DetalleTaller
          key={seleccion}
          id={seleccion}
          vista={vista}
          token={token}
          salir={salir}
          alVer={(nueva) => ir({ taller: seleccion, vista: nueva })}
          alVolver={() => ir({})}
          alCambiar={refrescar}
        />
      )}
      {/* Oculta y no desmontada: al volver siguen los filtros y la página. */}
      <div hidden={seleccion !== null} className="space-y-5">
        {listado && <Resumen listado={listado} />}
        <section className="min-w-0 space-y-4 rounded-xl border bg-card p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-2xl font-semibold">Talleres</h2>
            <div className="flex items-center gap-3">
              {actualizadoEn && (
                <span className="text-xs text-muted-foreground tabular-nums">
                  Actualizado a las {HORA.format(actualizadoEn)}
                </span>
              )}
              <Button type="button" variant="outline" disabled={actualizando} onClick={recargar}>
                <RefreshCw aria-hidden className={actualizando ? 'motion-safe:animate-spin' : ''} />
                Actualizar
              </Button>
            </div>
          </div>
          <form className="flex flex-wrap items-end gap-2" onSubmit={buscar}>
            <label className="flex flex-col gap-1 text-sm">
              <span>Nombre o subdominio</span>
              <Input name="buscar" maxLength={100} />
            </label>
            <div className="flex flex-col gap-1 text-sm">
              <label htmlFor="panel-filtro-estado">Estado</label>
              <select id="panel-filtro-estado" name="estado" className={CLASE_SELECT}>
                <option value="">Todos</option>
                {estadoPanelTaller.options.map((estado) => (
                  <option key={estado} value={estado}>
                    {ESTADOS[estado]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1 text-sm">
              <label htmlFor="panel-filtro-planes">Plan</label>
              <select id="panel-filtro-planes" name="planes" className={CLASE_SELECT}>
                <option value="">Todos</option>
                <option value="personalizados">Personalizados</option>
              </select>
            </div>
            <Button type="submit" variant="outline">
              Buscar
            </Button>
          </form>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          {!listado && !error && (
            <p role="status" className="text-sm">
              Cargando talleres…
            </p>
          )}
          {listado &&
            (listado.talleres.length === 0 ? (
              <p>No hay talleres con esos filtros.</p>
            ) : (
              <>
                <div className="overflow-x-auto rounded-lg border">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-muted">
                      <tr>
                        <th className="p-3">Taller</th>
                        <th scope="col" className="hidden px-3 sm:table-cell">
                          Plan
                        </th>
                        <th scope="col" className="px-3">
                          Estado
                        </th>
                        <th scope="col" className="hidden px-3 md:table-cell">
                          Próximo cobro
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {listado.talleres.map((t) => (
                        <tr key={t.id} className="border-t hover:bg-muted/45">
                          <td className="p-3">
                            <button
                              id={`panel-abrir-${t.id}`}
                              type="button"
                              className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-sm text-left font-semibold underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                              onClick={() => ir({ taller: t.id })}
                            >
                              {t.nombre}
                              <ArrowUpRight
                                className="size-3.5 shrink-0 text-muted-foreground"
                                aria-hidden
                              />
                            </button>
                            <p className="break-all text-xs text-muted-foreground">
                              {t.subdominio}
                            </p>
                          </td>
                          <td className="hidden px-3 sm:table-cell">
                            {t.personalizado ? 'Personalizado' : nombres[t.plan]}
                            {t.personalizado && (
                              <p className="text-xs text-muted-foreground tabular-nums">
                                {formatoPesos(t.precioMensualCop)} al mes, sobre {nombres[t.plan]}
                              </p>
                            )}
                          </td>
                          <td className="px-3">
                            <EstadoTaller estado={t.estado} />
                          </td>
                          <td className="hidden px-3 tabular-nums md:table-cell">
                            {FECHA(t.proximoCobro)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Paginacion
                  nombre="Páginas de talleres"
                  pagina={listado.pagina}
                  total={listado.total}
                  porPagina={listado.porPagina}
                  alIr={irAPagina}
                />
              </>
            ))}
        </section>
      </div>
    </>
  );
}
