'use client';

import {
  detalleCompra,
  estadoCompra,
  listaCompras,
  proveedor,
  repuestoInventario,
  type DetalleCompra,
} from '@tallerlab/contracts';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { abrirComprobante } from '@/lib/abrir-comprobante';
import { fechaDe, formatoDia, hoyColombia } from '@/lib/fechas';
import { useSesion } from '@/lib/sesion';
import { FormularioCompra } from './formulario-compra';
import { PedidoSugerido } from './pedido-sugerido';

const RUTA = '/inventario/compras';
const moneda = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
type Catalogos = {
  proveedores: z.infer<typeof proveedor>[];
  repuestos: z.infer<typeof repuestoInventario>[];
};
type Lista = z.infer<typeof listaCompras>;

export function PanelCompras() {
  const { estado } = useSesion();
  if (estado.tipo !== 'activa') return null;
  if (!['ADMIN', 'RECEPCION'].includes(estado.sesion.usuario.rol)) {
    return <p>Solo administración y recepción tienen acceso a compras.</p>;
  }
  return <ComprasDelTaller />;
}

function ComprasDelTaller() {
  const { api, archivo } = useSesion();
  const [modo, setModo] = useState<'historial' | 'pedidos' | 'registro'>('historial');
  const [catalogos, setCatalogos] = useState<Catalogos | null>(null);
  const [lista, setLista] = useState<Lista | null>(null);
  const [pagina, setPagina] = useState(1);
  const [filtro, setFiltro] = useState<z.infer<typeof estadoCompra> | ''>('');
  const [detalle, setDetalle] = useState<DetalleCompra | null>(null);
  const [recarga, setRecarga] = useState(0);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (modo !== 'historial') return;
    let vigente = true;
    const query = new URLSearchParams({ pagina: String(pagina) });
    if (filtro) query.set('estado', filtro);
    void api(`${RUTA}?${query}`, listaCompras).then(
      (c) => {
        if (vigente) setLista(c);
      },
      () => {
        if (vigente) setError('No se pudo cargar el historial de compras.');
      },
    );
    return () => {
      vigente = false;
    };
  }, [api, filtro, modo, pagina, recarga]);

  useEffect(() => {
    if (modo !== 'registro') return;
    let vigente = true;
    void Promise.all([
      api('/inventario/proveedores', z.array(proveedor)),
      api('/inventario/repuestos', z.array(repuestoInventario)),
    ]).then(
      ([proveedores, repuestos]) => {
        if (vigente) setCatalogos({ proveedores, repuestos });
      },
      () => {
        if (vigente) setError('No se pudieron cargar los proveedores y repuestos.');
      },
    );
    return () => {
      vigente = false;
    };
  }, [api, modo]);

  function cambiarModo(nuevo: typeof modo) {
    setError(null);
    setAviso(null);
    setModo(nuevo);
  }

  async function ver(id: string) {
    setError(null);
    try {
      setDetalle(await api(`${RUTA}/${id}`, detalleCompra));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo abrir la factura.');
    }
  }

  async function pagar(id: string) {
    setOcupado(true);
    setError(null);
    try {
      setDetalle(await api(`${RUTA}/${id}/pago`, detalleCompra, { metodo: 'PATCH' }));
      setRecarga((n) => n + 1);
      setAviso('La factura quedó pagada.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar el pago.');
    } finally {
      setOcupado(false);
    }
  }

  async function descargar(id: string) {
    setError(null);
    try {
      abrirComprobante(await archivo(`${RUTA}/${id}/archivo`), 'factura.pdf');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo abrir el adjunto.');
    }
  }

  return (
    <div className="grid gap-5">
      <Link href="/taller/inventario" className="w-fit text-sm underline">
        Inventario
      </Link>
      <h1 className="font-heading text-3xl font-bold">Compras</h1>
      <div className="flex flex-wrap gap-2">
        <Button
          variant={modo === 'historial' ? 'default' : 'outline'}
          onClick={() => cambiarModo('historial')}
        >
          Facturas y cuentas por pagar
        </Button>
        <Button
          variant={modo === 'registro' ? 'default' : 'outline'}
          onClick={() => cambiarModo('registro')}
        >
          Nueva factura
        </Button>
        <Button
          variant={modo === 'pedidos' ? 'default' : 'outline'}
          onClick={() => cambiarModo('pedidos')}
        >
          Pedido sugerido
        </Button>
      </div>
      {aviso && (
        <p role="status" className="text-sm">
          {aviso}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {modo === 'pedidos' && <PedidoSugerido />}
      {modo === 'registro' &&
        catalogos &&
        (catalogos.proveedores.length && catalogos.repuestos.length ? (
          <FormularioCompra
            {...catalogos}
            alCancelar={() => cambiarModo('historial')}
            alGuardar={(c) => {
              setDetalle(c);
              setFiltro('');
              setPagina(1);
              cambiarModo('historial');
              setAviso('Factura guardada. Inventario actualizado.');
            }}
          />
        ) : (
          <p>Crea un proveedor y al menos un repuesto en Inventario para registrar una compra.</p>
        ))}
      {modo === 'registro' && !catalogos && !error && <p>Cargando proveedores y repuestos…</p>}
      {modo === 'historial' && (
        <>
          {detalle && (
            <section className="grid gap-3 rounded-xl border bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-heading text-xl font-semibold">Factura {detalle.numero}</h2>
                <Button variant="ghost" onClick={() => setDetalle(null)}>
                  Cerrar detalle
                </Button>
              </div>
              <p>
                {detalle.proveedor.nombre} · {formatoDia(detalle.fecha)} ·{' '}
                {moneda.format(detalle.total)}
              </p>
              <p className="text-sm">
                {detalle.pagadaEn
                  ? `Pagada el ${formatoDia(fechaDe(detalle.pagadaEn))}${detalle.pagadaPor ? ` por ${detalle.pagadaPor}` : ''}`
                  : `Pendiente · Vence el ${detalle.venceEl ? formatoDia(detalle.venceEl) : 'día sin registrar'}`}
              </p>
              <ul className="grid gap-1 text-sm">
                {detalle.lineas.map((l, i) => (
                  <li key={i}>
                    {l.cantidad} × {l.nombre} · {l.sku} · {moneda.format(l.costoUnitario)} por
                    unidad
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-2">
                {detalle.estado === 'PENDIENTE' && (
                  <Button disabled={ocupado} onClick={() => void pagar(detalle.id)}>
                    Marcar como pagada
                  </Button>
                )}
                {detalle.tieneArchivo && (
                  <Button variant="outline" onClick={() => void descargar(detalle.id)}>
                    Abrir adjunto
                  </Button>
                )}
              </div>
            </section>
          )}
          <section className="grid gap-3">
            <label className="grid max-w-xs gap-1 text-sm font-medium">
              Estado de pago
              <select
                value={filtro}
                className="rounded-md border bg-background px-3 py-2"
                onChange={(e) => {
                  setFiltro(e.target.value ? estadoCompra.parse(e.target.value) : '');
                  setPagina(1);
                }}
              >
                <option value="">Todas las facturas</option>
                <option value="PENDIENTE">Pendientes</option>
                <option value="PAGADA">Pagadas</option>
              </select>
            </label>
            {lista?.compras.length === 0 && <p>No hay facturas con ese estado.</p>}
            <ul className="grid gap-2">
              {lista?.compras.map((c) => {
                const vencida = c.estado === 'PENDIENTE' && c.venceEl && c.venceEl < hoyColombia();
                return (
                  <li
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3"
                  >
                    <div>
                      <p className="font-semibold">
                        {c.numero} · {c.proveedor.nombre}
                      </p>
                      <p className="text-sm">
                        {formatoDia(c.fecha)} · {moneda.format(c.total)} ·{' '}
                        {vencida ? 'Vencida' : c.estado === 'PAGADA' ? 'Pagada' : 'Pendiente'}
                      </p>
                    </div>
                    <Button
                      variant="outline"
                      aria-label={`Ver factura ${c.numero}`}
                      onClick={() => void ver(c.id)}
                    >
                      Ver factura
                    </Button>
                  </li>
                );
              })}
            </ul>
            {lista && (pagina > 1 || lista.hayMas) && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  disabled={pagina === 1}
                  onClick={() => setPagina((n) => n - 1)}
                >
                  Anterior
                </Button>
                <Button
                  variant="outline"
                  disabled={!lista.hayMas}
                  onClick={() => setPagina((n) => n + 1)}
                >
                  Siguiente
                </Button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
