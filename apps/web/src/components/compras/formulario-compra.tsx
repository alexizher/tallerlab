'use client';

import {
  detalleCompra,
  nuevaCompra,
  repuestoInventario,
  type DetalleCompra,
  type Proveedor,
  type RepuestoInventario,
} from '@tallerlab/contracts';
import { useRef, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { Campo } from '@/components/configuracion/campo';
import { Button } from '@/components/ui/button';
import { hoyColombia } from '@/lib/fechas';
import { useSesion } from '@/lib/sesion';

interface Linea {
  readonly id: number;
  readonly repuestoId: string;
  readonly cantidad: string;
  readonly costo: string;
}
const vacia = (id: number): Linea => ({ id, repuestoId: '', cantidad: '1', costo: '' });

export function FormularioCompra({
  proveedores,
  repuestos,
  alGuardar,
  alCancelar,
}: {
  proveedores: readonly Proveedor[];
  repuestos: readonly RepuestoInventario[];
  alGuardar: (compra: DetalleCompra) => void;
  alCancelar: () => void;
}) {
  const { api } = useSesion();
  const contador = useRef(1);
  const [lineas, setLineas] = useState<Linea[]>([vacia(0)]);
  const [pagada, setPagada] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [encontrados, setEncontrados] = useState<RepuestoInventario[]>([]);
  const [buscando, setBuscando] = useState(false);
  const opciones = new Map([...repuestos, ...encontrados].map((r) => [r.id, r]));

  function editar(id: number, cambio: Partial<Omit<Linea, 'id'>>) {
    setLineas((lista) => lista.map((l) => (l.id === id ? { ...l, ...cambio } : l)));
  }

  async function buscarRepuesto() {
    setBuscando(true);
    setError(null);
    try {
      const ruta = `/inventario/repuestos?q=${encodeURIComponent(busqueda.trim())}`;
      const resultados = await api(ruta, z.array(repuestoInventario));
      setEncontrados((actual) => [
        ...new Map([...actual, ...resultados].map((r) => [r.id, r])).values(),
      ]);
      if (!resultados.length) setError('No hay repuestos que coincidan con la búsqueda.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo buscar el repuesto.');
    } finally {
      setBuscando(false);
    }
  }

  async function registrar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    const entrada = nuevaCompra.safeParse({
      proveedorId: datos.get('proveedor'),
      numero: datos.get('numero'),
      fecha: datos.get('fecha'),
      venceEl: datos.get('venceEl') || null,
      estado: pagada ? 'PAGADA' : 'PENDIENTE',
      lineas: lineas.map((l) => ({
        repuestoId: l.repuestoId,
        cantidad: Number(l.cantidad),
        costoUnitario: Number(l.costo),
      })),
    });
    if (!entrada.success) {
      setError(entrada.error.issues[0]?.message ?? 'Revisa los datos de la factura.');
      return;
    }
    const cuerpo = new FormData();
    cuerpo.set('datos', JSON.stringify(entrada.data));
    const adjunto = datos.get('archivo');
    if (adjunto instanceof File && adjunto.name) cuerpo.set('archivo', adjunto);
    setOcupado(true);
    setError(null);
    try {
      alGuardar(await api('/inventario/compras', detalleCompra, { metodo: 'POST', cuerpo }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar la compra.');
    } finally {
      setOcupado(false);
    }
  }

  return (
    <form onSubmit={(e) => void registrar(e)} className="rounded-xl border bg-card p-5">
      <fieldset disabled={ocupado} className="grid gap-4">
        <legend className="mb-3 font-heading text-xl font-semibold">Registrar factura</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-medium">
            Proveedor
            <select
              name="proveedor"
              required
              defaultValue=""
              className="rounded-md border bg-background px-3 py-2"
            >
              <option value="" disabled>
                Selecciona un proveedor
              </option>
              {proveedores.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
          </label>
          <Campo etiqueta="Número de factura" name="numero" required maxLength={80} />
          <Campo
            etiqueta="Fecha de factura"
            name="fecha"
            type="date"
            defaultValue={hoyColombia()}
            required
          />
          <Campo etiqueta="Fecha de vencimiento" name="venceEl" type="date" required={!pagada} />
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={pagada} onChange={(e) => setPagada(e.target.checked)} />
            La factura ya está pagada
          </label>
          <Campo
            etiqueta="Adjunto (foto o PDF)"
            name="archivo"
            type="file"
            accept="image/*,application/pdf"
          />
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Campo
            etiqueta="Buscar repuesto por SKU o nombre"
            name="busquedaRepuesto"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (busqueda.trim() && !buscando) void buscarRepuesto();
              }
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={buscando || !busqueda.trim()}
            onClick={() => void buscarRepuesto()}
          >
            Buscar repuesto
          </Button>
        </div>
        {lineas.map((l, indice) => (
          <div
            key={l.id}
            className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end"
          >
            <label className="grid gap-1 text-sm font-medium">
              Repuesto {indice + 1}
              <select
                value={l.repuestoId}
                required
                onChange={(e) => editar(l.id, { repuestoId: e.target.value })}
                className="min-w-0 rounded-md border bg-background px-3 py-2"
              >
                <option value="" disabled>
                  Selecciona un repuesto
                </option>
                {[...opciones.values()].map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nombre} · {r.sku}
                  </option>
                ))}
              </select>
            </label>
            <Campo
              etiqueta={`Cantidad ${indice + 1}`}
              name={`cantidad-${l.id}`}
              type="number"
              min={0.01}
              max={100000}
              step={0.01}
              required
              value={l.cantidad}
              onChange={(e) => editar(l.id, { cantidad: e.target.value })}
            />
            <Campo
              etiqueta={`Costo unitario ${indice + 1}`}
              name={`costo-${l.id}`}
              type="number"
              min={0}
              max={1000000000}
              step={0.01}
              required
              value={l.costo}
              onChange={(e) => editar(l.id, { costo: e.target.value })}
            />
            <Button
              type="button"
              variant="ghost"
              disabled={lineas.length === 1}
              aria-label={`Quitar línea ${indice + 1}`}
              onClick={() => setLineas((lista) => lista.filter((item) => item.id !== l.id))}
            >
              Quitar
            </Button>
          </div>
        ))}
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={lineas.length >= 100}
            onClick={() => {
              const id = contador.current++;
              setLineas((lista) => [...lista, vacia(id)]);
            }}
          >
            Agregar línea
          </Button>
          <Button type="submit">Guardar factura</Button>
          <Button type="button" variant="ghost" onClick={alCancelar}>
            Cancelar
          </Button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </fieldset>
    </form>
  );
}
