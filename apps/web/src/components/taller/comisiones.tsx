'use client';

import {
  mecanicoComision,
  reporteComisiones,
  tarifaComision,
  type MecanicoComision,
  type ReporteComisiones,
  type TarifaComision,
} from '@tallerlab/contracts';
import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { Paginacion, usePaginas } from '@/components/paginacion';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';

const zona = { timeZone: 'America/Bogota' };
const mesActual = () => new Date().toLocaleDateString('en-CA', zona).slice(0, 7);
const fecha = (valor: string) => new Date(valor).toLocaleDateString('es-CO', zona);
const moneda = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 2,
});
const campo = 'rounded-md border bg-background px-3 py-2';
const mensaje = (e: unknown, defecto: string) => (e instanceof Error ? e.message : defecto);

export function PanelComisiones() {
  const { api, archivo, estado } = useSesion();
  const admin = estado.tipo === 'activa' && estado.sesion.usuario.rol === 'ADMIN';
  const [mes, setMes] = useState(mesActual);
  const [revision, actualizar] = useState(0);
  const [reporte, setReporte] = useState<ReporteComisiones | null>(null);
  const [tarifas, setTarifas] = useState<MecanicoComision[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const vigente = reporte?.mes === mes ? reporte : null;

  useEffect(() => {
    let activo = true;
    api(`/comisiones?mes=${mes}`, reporteComisiones).then(
      (r) => {
        if (activo) {
          setReporte(r);
          setError(null);
        }
      },
      (e: unknown) => {
        if (activo) setError(mensaje(e, 'No se pudo cargar el reporte.'));
      },
    );
    return () => {
      activo = false;
    };
  }, [api, mes, revision]);

  useEffect(() => {
    if (!admin) return;
    let activo = true;
    api('/comisiones/tarifas', z.array(mecanicoComision)).then(
      (r) => {
        if (activo) setTarifas(r);
      },
      (e: unknown) => {
        if (activo) setError(mensaje(e, 'No se pudieron cargar las tarifas.'));
      },
    );
    return () => {
      activo = false;
    };
  }, [api, admin]);

  async function liquidar() {
    setOcupado(true);
    setError(null);
    try {
      setReporte(
        await api('/comisiones/liquidar', reporteComisiones, { metodo: 'POST', cuerpo: { mes } }),
      );
      setConfirmar(false);
    } catch (e) {
      setError(mensaje(e, 'No se pudo liquidar el mes.'));
    } finally {
      setOcupado(false);
    }
  }

  async function exportar() {
    try {
      const url = URL.createObjectURL(await archivo(`/comisiones/csv?mes=${mes}`));
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = `comisiones-${mes}.csv`;
      enlace.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(mensaje(e, 'No se pudo exportar el CSV.'));
    }
  }

  function tarifaGuardada(id: string, tarifa: TarifaComision) {
    setTarifas((actual) => actual?.map((m) => (m.id === id ? { ...m, tarifa } : m)) ?? null);
    actualizar((anterior) => anterior + 1);
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-heading text-3xl font-semibold">Comisiones</h1>
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1">
          Mes
          <input
            type="month"
            className={campo}
            value={mes}
            max={mesActual()}
            disabled={ocupado}
            onChange={(e) => {
              if (!e.target.value) return;
              setError(null);
              setConfirmar(false);
              setMes(e.target.value);
            }}
          />
        </label>
        <Button type="button" variant="outline" disabled={!vigente} onClick={() => void exportar()}>
          Exportar CSV
        </Button>
        {admin && vigente && !vigente.liquidadoEn && mes < mesActual() && !confirmar && (
          <Button type="button" onClick={() => setConfirmar(true)}>
            Liquidar mes
          </Button>
        )}
      </div>
      {confirmar && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border p-3">
          <p>Se guardarán los importes de {mes} como definitivos.</p>
          <Button type="button" disabled={ocupado} onClick={() => void liquidar()}>
            Confirmar liquidación
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={ocupado}
            onClick={() => setConfirmar(false)}
          >
            Cancelar
          </Button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {vigente && <DetalleComisiones reporte={vigente} />}
      {admin && tarifas && (
        <section className="flex flex-col gap-3">
          <h2 className="font-heading text-xl font-semibold">Tarifas del personal</h2>
          {tarifas.length === 0 && <p>No hay personal asignable.</p>}
          {tarifas.map((m) => (
            <EditarTarifa key={m.id} mecanico={m} guardada={(t) => tarifaGuardada(m.id, t)} />
          ))}
        </section>
      )}
    </div>
  );
}

function DetalleComisiones({ reporte }: { readonly reporte: ReporteComisiones }) {
  const totales = new Map<
    string,
    { nombre: string; comision: number; manoObra: number; ordenes: Set<string> }
  >();
  const { visibles, paginacion } = usePaginas(reporte.movimientos);
  for (const m of reporte.movimientos) {
    const total = totales.get(m.mecanicoId) ?? {
      nombre: m.mecanico,
      comision: 0,
      manoObra: 0,
      ordenes: new Set(),
    };
    total.comision += Math.round(m.comision * 100);
    total.manoObra += Math.round(m.manoObra * 100);
    total.ordenes.add(m.ordenId);
    totales.set(m.mecanicoId, total);
  }
  return (
    <section className="flex flex-col gap-3">
      <p role="status">
        {reporte.liquidadoEn
          ? `Liquidado el ${fecha(reporte.liquidadoEn)}`
          : 'Pendiente de liquidación'}
      </p>
      {reporte.movimientos.length === 0 ? (
        <p>No hay movimientos en este mes.</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            {[...totales].map(([id, total]) => (
              <article key={id} className="rounded-md border p-3">
                <h2 className="font-semibold">{total.nombre}</h2>
                <p>Comisión {moneda.format(total.comision / 100)}</p>
                <p className="text-sm text-muted-foreground">
                  Mano de obra {moneda.format(total.manoObra / 100)} · Órdenes {total.ordenes.size}
                </p>
              </article>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="tabla-apilada w-full text-left text-sm">
              <thead>
                <tr className="border-b">
                  <th className="p-2">Fecha</th>
                  <th className="p-2">Orden</th>
                  <th className="p-2">Mecánico</th>
                  <th className="p-2">Servicio</th>
                  <th className="p-2">Mano de obra</th>
                  <th className="p-2">Comisión</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((m, indice) => (
                  <tr key={`${m.lineaId}-${indice}`} className="border-b">
                    <td data-etiqueta="Fecha" className="p-2">
                      {fecha(m.fecha)}
                    </td>
                    <td data-etiqueta="Orden" className="p-2">
                      {m.numeroOrden}
                    </td>
                    <td data-etiqueta="Mecánico" className="p-2">
                      {m.mecanico}
                    </td>
                    <td data-etiqueta="Servicio" className="p-2">
                      {m.descripcion}
                      {m.tipo === 'DEVOLUCION' && ' (devolución)'}
                    </td>
                    <td data-etiqueta="Mano de obra" className="p-2">
                      {moneda.format(m.manoObra)}
                    </td>
                    <td data-etiqueta="Comisión" className="p-2">
                      {moneda.format(m.comision)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Paginacion nombre="Páginas de comisiones" {...paginacion} />
        </>
      )}
    </section>
  );
}

function EditarTarifa({
  mecanico,
  guardada,
}: {
  readonly mecanico: MecanicoComision;
  readonly guardada: (tarifa: TarifaComision) => void;
}) {
  const { api } = useSesion();
  const [tipo, setTipo] = useState<TarifaComision['tipo']>(mecanico.tarifa?.tipo ?? 'PORCENTAJE');
  const [valor, setValor] = useState(mecanico.tarifa?.valor.toString() ?? '');
  const [estado, setEstado] = useState<'lista' | 'guardando' | 'guardada'>('lista');
  const [error, setError] = useState<string | null>(null);

  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setEstado('guardando');
    setError(null);
    try {
      guardada(
        await api(`/comisiones/tarifas/${mecanico.id}`, tarifaComision, {
          metodo: 'PUT',
          cuerpo: { tipo, valor: Number(valor) },
        }),
      );
      setEstado('guardada');
    } catch (e) {
      setEstado('lista');
      setError(mensaje(e, 'No se pudo guardar la tarifa.'));
    }
  }

  return (
    <form
      className="flex flex-wrap items-end gap-3 rounded-md border p-3"
      onSubmit={(e) => void guardar(e)}
    >
      <p className="w-full font-semibold">{mecanico.nombre}</p>
      <label className="flex flex-col gap-1">
        Tipo de comisión
        <select
          className={campo}
          value={tipo}
          disabled={estado === 'guardando'}
          onChange={(e) => {
            setTipo(e.target.value === 'FIJA' ? 'FIJA' : 'PORCENTAJE');
            setEstado('lista');
          }}
        >
          <option value="PORCENTAJE">Porcentaje de mano de obra</option>
          <option value="FIJA">Valor fijo por servicio</option>
        </select>
      </label>
      <label className="flex flex-col gap-1">
        {tipo === 'FIJA' ? 'Valor en pesos' : 'Porcentaje'}
        <input
          className={campo}
          type="number"
          disabled={estado === 'guardando'}
          required
          min={0}
          step="0.01"
          max={tipo === 'FIJA' ? 9999999999.99 : 100}
          value={valor}
          onChange={(e) => {
            setValor(e.target.value);
            setEstado('lista');
          }}
        />
      </label>
      <Button type="submit" variant="outline" disabled={estado === 'guardando'}>
        Guardar tarifa
      </Button>
      {estado === 'guardada' && <span role="status">Guardada</span>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
