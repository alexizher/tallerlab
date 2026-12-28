'use client';

import {
  type AccionPanelTaller,
  estadoPanelTaller,
  type FichaPanelPlataforma,
  fichaPanelPlataforma,
  type ListadoPanelPlataforma,
  listadoPanelPlataforma,
  planTaller,
} from '@tallerlab/contracts';
import { ArrowUpRight, CircleDollarSign, Clock3, Store } from 'lucide-react';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ErrorApi, peticion } from '@/lib/api';
import { formatoPesos } from '@/lib/formato';
import { AccionesTaller } from './acciones-taller';
import { useNombresPlan } from './catalogo-contexto';
import { CLASE_SELECT, ESTADOS, FECHA, RUTA, textoError } from './comun';
import { EstadoTaller } from './estado-taller';
import { Ficha } from './ficha-taller';

export function Talleres({ token, salir }: { readonly token: string; readonly salir: () => void }) {
  const [consulta, setConsulta] = useState({ buscar: '', estado: '', pagina: 1 });
  const [listado, setListado] = useState<ListadoPanelPlataforma | null>(null);
  const nombres = useNombresPlan();
  const [error, setError] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<string | null>(null);
  const [ficha, setFicha] = useState<FichaPanelPlataforma | null>(null);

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
    peticion(`${RUTA}/talleres?${parametros}`, listadoPanelPlataforma, { token }).then(
      (datos) => {
        if (vigente) setListado(datos);
      },
      (fallo: unknown) => {
        if (vigente) manejar(fallo);
      },
    );
    return () => {
      vigente = false;
    };
  }, [consulta, manejar, token]);

  useEffect(() => {
    if (!seleccion) return;
    let vigente = true;
    peticion(`${RUTA}/talleres/${seleccion}`, fichaPanelPlataforma, { token }).then(
      (datos) => {
        if (vigente) setFicha(datos);
      },
      (fallo: unknown) => {
        if (vigente) manejar(fallo);
      },
    );
    return () => {
      vigente = false;
    };
  }, [seleccion, manejar, token]);

  function buscar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    setError(null);
    setListado(null);
    setConsulta({
      buscar: String(datos.get('buscar') ?? ''),
      estado: String(datos.get('estado') ?? ''),
      pagina: 1,
    });
  }

  function irAPagina(pagina: number) {
    setError(null);
    setListado(null);
    setConsulta({ ...consulta, pagina });
  }

  /** La ficha después de un cambio; el listado se recarga por si cambió el estado o el plan. */
  const actualizar = useCallback((nueva: FichaPanelPlataforma) => {
    setFicha((actual) => (actual?.taller.id === nueva.taller.id ? nueva : actual));
    setConsulta((actual) => ({ ...actual }));
  }, []);

  async function aplicar(accion: AccionPanelTaller) {
    if (!seleccion) return;
    setError(null);
    try {
      const nueva = await peticion(`${RUTA}/talleres/${seleccion}/acciones`, fichaPanelPlataforma, {
        token,
        metodo: 'POST',
        cuerpo: accion,
      });
      actualizar(nueva);
      return true;
    } catch (fallo) {
      if (fallo instanceof ErrorApi && fallo.status === 401) {
        salir();
        return false;
      }
      throw fallo;
    }
  }

  return (
    <div className="space-y-6">
      {listado && <Resumen listado={listado} />}
      <div
        className={
          seleccion ? 'grid items-start gap-5 xl:grid-cols-[minmax(0,4fr)_minmax(0,5fr)]' : ''
        }
      >
        <section className="min-w-0 space-y-4 rounded-xl border bg-card p-4 sm:p-5">
          <h2 className="font-heading text-2xl font-semibold">Talleres</h2>
          <form className="flex flex-wrap items-end gap-2" onSubmit={buscar}>
            <label className="space-y-1 text-sm">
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
                        {!seleccion && (
                          <th scope="col" className="hidden px-3 md:table-cell">
                            Próximo cobro
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {listado.talleres.map((t) => (
                        <tr
                          key={t.id}
                          className={
                            seleccion === t.id
                              ? 'border-t bg-primary/5'
                              : 'border-t hover:bg-muted/45'
                          }
                        >
                          <td className="p-3">
                            <button
                              id={`panel-abrir-${t.id}`}
                              type="button"
                              className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-sm text-left font-semibold underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                              aria-expanded={seleccion === t.id}
                              aria-controls={seleccion === t.id ? 'panel-ficha-taller' : undefined}
                              onClick={() => {
                                if (seleccion === t.id) return;
                                setError(null);
                                setFicha(null);
                                setSeleccion(t.id);
                              }}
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
                          <td className="hidden px-3 sm:table-cell">{nombres[t.plan]}</td>
                          <td className="px-3">
                            <EstadoTaller estado={t.estado} />
                          </td>
                          {!seleccion && (
                            <td className="hidden px-3 tabular-nums md:table-cell">
                              {FECHA(t.proximoCobro)}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={listado.pagina === 1}
                    onClick={() => irAPagina(listado.pagina - 1)}
                  >
                    Anterior
                  </Button>
                  <span>
                    Página {listado.pagina} de {Math.ceil(listado.total / listado.porPagina)}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={listado.pagina * listado.porPagina >= listado.total}
                    onClick={() => irAPagina(listado.pagina + 1)}
                  >
                    Siguiente
                  </Button>
                </div>
              </>
            ))}
        </section>
        {seleccion && (
          <section
            id="panel-ficha-taller"
            aria-label="Ficha del taller"
            className="min-w-0 space-y-5 rounded-xl border bg-card p-4 sm:p-5"
          >
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setSeleccion(null);
                setFicha(null);
                document.getElementById(`panel-abrir-${seleccion}`)?.focus();
              }}
            >
              Cerrar ficha
            </Button>
            {ficha ? (
              <Ficha
                key={ficha.taller.id}
                ficha={ficha}
                token={token}
                salir={salir}
                alCambiar={actualizar}
              >
                <AccionesTaller ficha={ficha} aplicar={aplicar} />
              </Ficha>
            ) : (
              !error && <p role="status">Cargando ficha…</p>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function Resumen({ listado }: { readonly listado: ListadoPanelPlataforma }) {
  const nombres = useNombresPlan();
  const { porEstado, porPlan, ingresosMesCop } = listado.resumen;
  const total = Object.values(porEstado).reduce((suma, cantidad) => suma + cantidad, 0);
  return (
    <section className="grid gap-3 sm:grid-cols-3" aria-label="Resumen de la plataforma">
      <div className="space-y-2 rounded-xl border bg-primary/5 p-4">
        <CircleDollarSign className="size-5 text-primary" aria-hidden />
        <h2 className="text-sm font-medium">Cobros aprobados este mes</h2>
        <p className="font-heading text-2xl font-semibold tabular-nums">
          {formatoPesos(ingresosMesCop)}{' '}
          <span className="text-xs font-medium text-muted-foreground">COP</span>
        </p>
      </div>
      <div className="space-y-2 rounded-xl border bg-card p-4">
        <Store className="size-5 text-muted-foreground" aria-hidden />
        <h2 className="text-sm font-medium">Talleres registrados</h2>
        <p className="font-heading text-2xl font-semibold tabular-nums">{total}</p>
        <p className="text-xs text-muted-foreground">
          {planTaller.options.map((plan) => `${porPlan[plan]} ${nombres[plan]}`).join(' · ')}
        </p>
      </div>
      <div className="space-y-2 rounded-xl border bg-card p-4">
        <Clock3 className="size-5 text-muted-foreground" aria-hidden />
        <h2 className="text-sm font-medium">Talleres en prueba</h2>
        <p className="font-heading text-2xl font-semibold tabular-nums">{porEstado.PRUEBA}</p>
        <p className="text-xs text-muted-foreground">
          {porEstado.EN_MORA} en mora · {porEstado.SOLO_LECTURA} en solo lectura
        </p>
      </div>
    </section>
  );
}
