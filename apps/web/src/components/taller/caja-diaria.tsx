'use client';

import {
  cajaDiaria,
  consultaIngresos,
  historialCaja,
  type CajaDiaria,
  type ConsultaIngresos,
} from '@tallerlab/contracts';
import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NOMBRE_METODO } from '@/lib/pagos';
import { diaEnPalabras, fechaYHora } from '@/lib/recibo';
import { useSesion } from '@/lib/sesion';
import { cn } from '@/lib/utils';

const API = '/ingresos/caja';
const MEDIOS = ['EFECTIVO', 'TRANSFERENCIA', 'TARJETA', 'BREB', 'OTRO'] as const;
const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
const pesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP' });
const dinero = {
  type: 'number',
  min: 0,
  max: 9_999_999_999.99,
  step: 0.01,
  required: true,
} as const;
type Guardar = (ruta: string, cuerpo: unknown) => Promise<boolean>;

export function PanelCajaDiaria() {
  const { api, estado } = useSesion();
  const [rango, setRango] = useState<ConsultaIngresos>(() => ({ desde: hoy(), hasta: hoy() }));
  const [consulta, setConsulta] = useState(rango);
  const [fechaApertura, setFechaApertura] = useState(hoy);
  const [cajas, setCajas] = useState<CajaDiaria[]>([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actualizar, setActualizar] = useState(0);

  useEffect(() => {
    let vigente = true;
    const { desde, hasta } = consulta;
    api(`${API}?desde=${desde}&hasta=${hasta}`, historialCaja).then(
      (datos) => {
        if (!vigente) return;
        setCajas(datos);
        setCargando(false);
      },
      (fallo: unknown) => {
        if (!vigente) return;
        setError(mensaje(fallo));
        setCargando(false);
      },
    );
    return () => {
      vigente = false;
    };
  }, [api, consulta, actualizar]);

  function consultar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const validada = consultaIngresos.safeParse(rango);
    if (!validada.success) {
      setError('La fecha inicial debe ser anterior o igual a la fecha final.');
      return;
    }
    setError(null);
    setCargando(true);
    setCajas([]);
    setConsulta(validada.data);
  }

  const guardar: Guardar = async (ruta, cuerpo) => {
    setGuardando(true);
    setError(null);
    try {
      const caja = await api(ruta, cajaDiaria, { metodo: 'POST', cuerpo });
      if (caja.fecha < consulta.desde || caja.fecha > consulta.hasta) {
        const nuevoRango = { desde: caja.fecha, hasta: caja.fecha };
        setCargando(true);
        setCajas([]);
        setRango(nuevoRango);
        setConsulta(nuevoRango);
      } else {
        setCajas((anteriores) =>
          [...anteriores.filter((anterior) => anterior.id !== caja.id), caja].sort((a, b) =>
            b.fecha.localeCompare(a.fecha),
          ),
        );
      }
      return true;
    } catch (fallo) {
      setError(mensaje(fallo));
      setActualizar((n) => n + 1);
      return false;
    } finally {
      setGuardando(false);
    }
  };

  const admin = estado.tipo === 'activa' && estado.sesion.usuario.rol === 'ADMIN';
  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-heading text-3xl font-semibold">Caja diaria</h1>
      <section className="space-y-3 rounded-md border p-4">
        <h2 className="font-heading text-lg font-semibold">Apertura</h2>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(evento) => {
            evento.preventDefault();
            const datos = new FormData(evento.currentTarget);
            void guardar(API, { fecha: fechaApertura, baseEfectivo: Number(datos.get('base')) });
          }}
        >
          <Campo etiqueta="Fecha de apertura">
            <Input
              type="date"
              required
              max={hoy()}
              value={fechaApertura}
              onChange={(evento) => setFechaApertura(evento.target.value)}
            />
          </Campo>
          <Campo etiqueta="Base en efectivo (COP)">
            <Input name="base" {...dinero} defaultValue={0} />
          </Campo>
          <Button type="submit" disabled={guardando || cargando}>
            Abrir caja
          </Button>
        </form>
      </section>
      <section className="flex flex-col gap-4">
        <h2 className="font-heading text-lg font-semibold">Historial y reporte</h2>
        <form onSubmit={consultar} className="flex flex-wrap items-end gap-3">
          <Campo etiqueta="Desde">
            <Input
              type="date"
              required
              value={rango.desde}
              onChange={(evento) => setRango({ ...rango, desde: evento.target.value })}
            />
          </Campo>
          <Campo etiqueta="Hasta">
            <Input
              type="date"
              required
              value={rango.hasta}
              onChange={(evento) => setRango({ ...rango, hasta: evento.target.value })}
            />
          </Campo>
          <Button type="submit" variant="outline" disabled={guardando || cargando}>
            Consultar
          </Button>
        </form>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        {cargando && (
          <p role="status" className="text-sm text-muted-foreground">
            Cargando cajas…
          </p>
        )}
        {!cargando && !error && cajas.length === 0 && (
          <p className="text-sm text-muted-foreground">No hay cajas registradas en este rango.</p>
        )}
        {cajas.map((caja) => (
          <Detalle
            key={caja.id}
            caja={caja}
            guardar={guardar}
            admin={admin}
            bloqueada={guardando || cargando}
          />
        ))}
      </section>
    </div>
  );
}

function mensaje(fallo: unknown) {
  return fallo instanceof Error ? fallo.message : 'No se pudo completar la operación de caja.';
}

function Campo({
  etiqueta,
  children,
}: {
  readonly etiqueta: string;
  readonly children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span>{etiqueta}</span>
      {children}
    </label>
  );
}

function Detalle({
  caja,
  admin,
  guardar,
  bloqueada,
}: {
  readonly caja: CajaDiaria;
  readonly admin: boolean;
  readonly guardar: Guardar;
  readonly bloqueada: boolean;
}) {
  const { cierre } = caja;
  const ruta = `${API}/${caja.id}`;

  function accion(url: string, cuerpo: (datos: FormData) => unknown) {
    return (evento: FormEvent<HTMLFormElement>) => {
      evento.preventDefault();
      const formulario = evento.currentTarget;
      void guardar(`${ruta}/${url}`, cuerpo(new FormData(formulario))).then((listo) => {
        if (listo) formulario.reset();
      });
    };
  }

  return (
    <article className="flex flex-col gap-4 rounded-md border p-4">
      <header>
        <h3 className="font-heading text-base font-semibold">
          {diaEnPalabras(caja.fecha)} · {cierre ? 'Cerrada' : 'Abierta'}
        </h3>
        <p className="text-sm text-muted-foreground">
          Base de {pesos.format(caja.baseEfectivo)}. Apertura por {caja.abiertaPor} el{' '}
          {fechaYHora(caja.abiertaEn)}.
        </p>
      </header>
      <form
        className="space-y-3"
        onSubmit={accion('cerrar', (datos) => {
          const contado = { EFECTIVO: 0, TRANSFERENCIA: 0, TARJETA: 0, BREB: 0, OTRO: 0 };
          for (const medio of MEDIOS) contado[medio] = Number(datos.get(medio));
          const nota = String(datos.get('nota') ?? '').trim();
          return { contado, ...(nota ? { nota } : {}) };
        })}
      >
        <div className="overflow-x-auto">
          <table className={cn('w-full text-left text-sm', cierre && 'tabla-apilada')}>
            <thead>
              <tr>
                <th>Medio</th>
                <th>Esperado</th>
                <th>Contado</th>
                {cierre && <th>Diferencia</th>}
              </tr>
            </thead>
            <tbody>
              {MEDIOS.map((medio) => (
                <tr key={medio} className="border-t">
                  <th scope="row" className="py-2 pr-2 font-normal max-md:font-medium">
                    {NOMBRE_METODO[medio]}
                  </th>
                  <td data-etiqueta="Esperado" className="pr-2 tabular-nums">
                    {pesos.format(caja.esperado[medio])}
                  </td>
                  {cierre ? (
                    <>
                      <td data-etiqueta="Contado" className="pr-2 tabular-nums">
                        {pesos.format(cierre.contado[medio])}
                      </td>
                      <td data-etiqueta="Diferencia" className="tabular-nums">
                        {pesos.format(cierre.diferencia[medio])}
                      </td>
                    </>
                  ) : (
                    <td className="py-1">
                      <Input
                        name={medio}
                        aria-label={`Contado en ${NOMBRE_METODO[medio]}`}
                        {...dinero}
                        min={medio === 'EFECTIVO' ? 0 : -dinero.max}
                        className="min-w-24 sm:w-32"
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!cierre && (
          <div className="flex flex-wrap items-end gap-3">
            <Campo etiqueta="Nota si hay diferencia">
              <Input name="nota" maxLength={500} />
            </Campo>
            <Button type="submit" disabled={bloqueada}>
              Cerrar caja
            </Button>
          </div>
        )}
      </form>
      {cierre && (
        <div className="text-sm">
          <p>
            Cierre por {cierre.por} el {fechaYHora(cierre.en)}.
          </p>
          {cierre.nota && <p>{cierre.nota}</p>}
        </div>
      )}
      <section className="border-t pt-3">
        <h4 className="mb-2 text-sm font-medium">Egresos en efectivo</h4>
        {caja.egresos.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin egresos registrados.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {caja.egresos.map((egreso) => (
              <li key={egreso.id}>
                {pesos.format(egreso.valor)} · {egreso.motivo} · {egreso.registradoPor} ·{' '}
                {fechaYHora(egreso.registradoEn)}
              </li>
            ))}
          </ul>
        )}
        {!cierre && (
          <form
            className="mt-3 flex flex-wrap items-end gap-3"
            onSubmit={accion('egresos', (datos) => ({
              valor: Number(datos.get('valor')),
              motivo: datos.get('motivo'),
            }))}
          >
            <Campo etiqueta="Valor del egreso (COP)">
              <Input name="valor" {...dinero} min={0.01} />
            </Campo>
            <Campo etiqueta="Motivo del egreso">
              <Input name="motivo" required maxLength={500} />
            </Campo>
            <Button type="submit" variant="outline" disabled={bloqueada}>
              Registrar egreso
            </Button>
          </form>
        )}
      </section>
      {cierre && admin && (
        <form
          className="flex flex-wrap items-end gap-3 border-t pt-3"
          onSubmit={accion('reabrir', (datos) => ({
            motivo: datos.get('motivo'),
          }))}
        >
          <Campo etiqueta="Motivo de reapertura">
            <Input name="motivo" required maxLength={500} />
          </Campo>
          <Button type="submit" variant="outline" disabled={bloqueada}>
            Reabrir caja
          </Button>
        </form>
      )}
    </article>
  );
}
