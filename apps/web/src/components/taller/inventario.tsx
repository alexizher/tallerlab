'use client';

import {
  movimientoKardex,
  type MovimientoKardex,
  proveedor,
  type Proveedor,
  repuestoInventario,
  type RepuestoInventario,
} from '@tallerlab/contracts';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Campo } from '@/components/configuracion/campo';
import { Button } from '@/components/ui/button';
import { formatoPesos } from '@/lib/formato';
import { useSesion } from '@/lib/sesion';
import { EscanerCodigo } from './escaner-codigo';
import { ImportarInventario } from './importar-inventario';

const numero = (f: FormData, campo: string) => Number(f.get(campo));
/** Campo opcional: vacío es null (sin vida útil por ese criterio). */
const opcional = (f: FormData, campo: string) => {
  const v = String(f.get(campo) ?? '').trim();
  return v === '' ? null : Number(v);
};

function vidaEnTexto(r: RepuestoInventario): string | null {
  const partes = [
    r.vidaKm !== null && `${r.vidaKm.toLocaleString('es-CO')} km`,
    r.vidaDias !== null && `${r.vidaDias} días`,
  ].filter(Boolean);
  return partes.length > 0 ? `se cambia cada ${partes.join(' o ')}` : null;
}

export function PanelInventario() {
  const { api, estado } = useSesion();
  const esAdmin = estado.tipo === 'activa' && estado.sesion.usuario.rol === 'ADMIN';
  // El mecánico solo consulta existencias: sin kardex, entradas ni costos.
  const soloConsulta = estado.tipo === 'activa' && estado.sesion.usuario.rol === 'MECANICO';
  const [busqueda, setBusqueda] = useState('');
  const [repuestos, setRepuestos] = useState<readonly RepuestoInventario[]>([]);
  const [proveedores, setProveedores] = useState<readonly Proveedor[]>([]);
  const [elegido, setElegido] = useState<RepuestoInventario | null>(null);
  const [kardex, setKardex] = useState<readonly MovimientoKardex[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** Código del repuesto nuevo: se escribe o se lee con la cámara. */
  const [skuNuevo, setSkuNuevo] = useState('');

  const cargar = useCallback(
    (q: string) =>
      api(`/inventario/repuestos?q=${encodeURIComponent(q)}`, z.array(repuestoInventario)).then(
        setRepuestos,
        () => setError('No se pudo cargar el inventario.'),
      ),
    [api],
  );

  useEffect(() => {
    void cargar('');
    if (soloConsulta) return;
    api('/inventario/proveedores', z.array(proveedor)).then(setProveedores, () => undefined);
  }, [api, cargar, soloConsulta]);

  async function verKardex(r: RepuestoInventario) {
    setElegido(r);
    setKardex(await api(`/inventario/repuestos/${r.id}/kardex`, z.array(movimientoKardex)));
  }

  /** Con la cámara: si el código es el SKU de un repuesto, abre su kardex. */
  async function escaneado(codigo: string) {
    setBusqueda(codigo);
    try {
      const lista = await api(
        `/inventario/repuestos?q=${encodeURIComponent(codigo)}`,
        z.array(repuestoInventario),
      );
      setRepuestos(lista);
      const exacto = lista.find((r) => r.sku.toLowerCase() === codigo.toLowerCase());
      if (exacto) await verKardex(exacto);
      if (lista.length > 0) return setError(null);
      if (!esAdmin) return setError(`No hay repuestos con el código ${codigo}.`);
      // Un código que no está es un repuesto nuevo: se deja listo para crearlo.
      setSkuNuevo(codigo);
      setError(
        `El código ${codigo} no está en el inventario. Quedó en Nuevo repuesto para crearlo.`,
      );
      document.getElementById('nombre')?.focus();
    } catch {
      setError('No se pudo buscar el código leído.');
    }
  }

  async function enviar(ruta: string, cuerpo: unknown, metodo: 'POST' | 'PATCH' = 'POST') {
    await guardar(ruta, cuerpo, metodo);
  }

  /** Igual que enviar, y dice si se guardó. */
  async function guardar(
    ruta: string,
    cuerpo: unknown,
    metodo: 'POST' | 'PATCH' = 'POST',
  ): Promise<boolean> {
    try {
      const actualizado = await api(ruta, z.unknown(), { metodo, cuerpo });
      setError(null);
      await cargar(busqueda);
      // Con PATCH llega el repuesto ya cambiado; si no, se recarga el que estaba abierto.
      if (metodo === 'PATCH') await verKardex(repuestoInventario.parse(actualizado));
      else if (elegido) await verKardex(elegido);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar');
      return false;
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-heading text-3xl font-semibold">Inventario</h1>
      {!soloConsulta && (
        <Link href="/taller/inventario/compras" className="w-fit text-sm font-medium underline">
          Compras y cuentas por pagar
        </Link>
      )}
      {esAdmin && <ImportarInventario alGuardar={() => void cargar(busqueda)} />}
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void cargar(busqueda);
        }}
      >
        <input
          aria-label="Buscar por SKU o nombre"
          autoFocus
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Escanea el código o escribe el nombre"
          className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2"
        />
        <Button type="submit">Buscar</Button>
        <EscanerCodigo alLeer={escaneado} />
      </form>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {repuestos.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              disabled={soloConsulta}
              onClick={() => void verKardex(r)}
              className="flex w-full flex-wrap justify-between gap-2 rounded-xl bg-card p-4 text-left disabled:cursor-default"
            >
              <span>
                <span className="block font-medium">{r.nombre}</span>
                <span className="block text-sm text-muted-foreground">
                  {r.sku}
                  {r.costoPromedio !== null && `, costo ${formatoPesos(r.costoPromedio)}`}
                  {vidaEnTexto(r) && `, ${vidaEnTexto(r)}`}
                </span>
              </span>
              <span className={r.bajoMinimo ? 'font-medium text-destructive' : ''}>
                {r.stock} en stock{r.bajoMinimo ? ', bajo el mínimo' : ''}
              </span>
            </button>
          </li>
        ))}
      </ul>

      {elegido && (
        <section className="flex flex-col gap-4 rounded-xl bg-card p-5">
          <h2 className="font-heading text-xl font-semibold">{elegido.nombre}</h2>
          <form
            action={(f) =>
              enviar(`/inventario/repuestos/${elegido.id}/entradas`, {
                cantidad: numero(f, 'cantidad'),
                costoUnitario: numero(f, 'costo'),
                ...(f.get('proveedorId') ? { proveedorId: f.get('proveedorId') } : {}),
              })
            }
            className="flex flex-col gap-2"
          >
            <h3 className="font-medium">Entrada de compra</h3>
            <Campo
              etiqueta="Cantidad"
              name="cantidad"
              type="number"
              step="0.01"
              min="0.01"
              required
            />
            <Campo etiqueta="Costo unitario" name="costo" type="number" min="0" required />
            <select name="proveedorId" aria-label="Proveedor" className="rounded-md border p-2">
              <option value="">Sin proveedor</option>
              {proveedores.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
            <Button type="submit" className="self-start">
              Registrar entrada
            </Button>
          </form>
          {esAdmin && (
            <form
              action={(f) =>
                enviar(`/inventario/repuestos/${elegido.id}/ajustes`, {
                  cantidad: numero(f, 'cantidad'),
                  motivo: String(f.get('motivo')),
                })
              }
              className="flex flex-col gap-2"
            >
              <h3 className="font-medium">Ajuste</h3>
              <Campo
                etiqueta="Cantidad (negativa para restar)"
                name="cantidad"
                type="number"
                step="0.01"
                required
              />
              <Campo etiqueta="Motivo" name="motivo" required minLength={3} />
              <Button type="submit" variant="outline" className="self-start">
                Registrar ajuste
              </Button>
            </form>
          )}
          {esAdmin && (
            <form
              key={elegido.id}
              action={(f) =>
                enviar(
                  `/inventario/repuestos/${elegido.id}/vida`,
                  { vidaKm: opcional(f, 'vidaKm'), vidaDias: opcional(f, 'vidaDias') },
                  'PATCH',
                )
              }
              className="flex flex-col gap-2"
            >
              <h3 className="font-medium">Cada cuánto se cambia</h3>
              <p className="text-sm text-muted-foreground">
                Con esto se avisa al cliente antes de que le toque, por km o por tiempo, lo que
                llegue primero. Deja vacío lo que no aplique.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <Campo
                  etiqueta="Km"
                  name="vidaKm"
                  type="number"
                  min="1"
                  defaultValue={elegido.vidaKm ?? ''}
                />
                <Campo
                  etiqueta="Días"
                  name="vidaDias"
                  type="number"
                  min="1"
                  defaultValue={elegido.vidaDias ?? ''}
                />
              </div>
              <Button type="submit" variant="outline" className="self-start">
                Guardar
              </Button>
            </form>
          )}
          <h3 className="font-medium">Kardex</h3>
          <ul className="flex flex-col gap-1 text-sm">
            {kardex.map((m) => (
              <li key={m.id}>
                {m.tipo} {m.cantidad} a {formatoPesos(m.costoUnitario)}: {m.motivo}
              </li>
            ))}
          </ul>
        </section>
      )}

      {esAdmin && (
        <form
          action={async (f) => {
            const creado = await guardar('/inventario/repuestos', {
              sku: skuNuevo.trim(),
              nombre: String(f.get('nombre')),
              precioVenta: numero(f, 'precio'),
              stockMinimo: numero(f, 'minimo'),
              vidaKm: opcional(f, 'vidaKm'),
              vidaDias: opcional(f, 'vidaDias'),
            });
            if (creado) setSkuNuevo('');
          }}
          className="flex flex-col gap-2 rounded-xl bg-card p-5"
        >
          <h2 className="font-heading text-xl font-semibold">Nuevo repuesto</h2>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-0 flex-1">
              <Campo
                etiqueta="Código (SKU o código de barras)"
                name="sku"
                value={skuNuevo}
                onChange={(e) => setSkuNuevo(e.target.value)}
                required
              />
            </div>
            <EscanerCodigo alLeer={setSkuNuevo} etiqueta="Leer el código del repuesto nuevo" />
          </div>
          <Campo etiqueta="Nombre" name="nombre" required />
          <Campo etiqueta="Precio de venta" name="precio" type="number" min="0" required />
          <Campo etiqueta="Stock mínimo" name="minimo" type="number" min="0" required />
          <Campo etiqueta="Se cambia cada (km, opcional)" name="vidaKm" type="number" min="1" />
          <Campo etiqueta="Se cambia cada (días, opcional)" name="vidaDias" type="number" min="1" />
          <Button type="submit" className="self-start">
            Crear repuesto
          </Button>
        </form>
      )}

      <form
        action={(f) =>
          enviar('/inventario/proveedores', {
            nombre: String(f.get('nombre')),
            correo: String(f.get('correo') ?? '').trim() || undefined,
          })
        }
        className="flex flex-col gap-2 rounded-xl bg-card p-5"
      >
        <h2 className="font-heading text-xl font-semibold">Nuevo proveedor</h2>
        <Campo etiqueta="Nombre" name="nombre" required />
        <Campo etiqueta="Correo del proveedor" name="correo" type="email" maxLength={254} />
        <Button type="submit" className="self-start">
          Crear proveedor
        </Button>
      </form>
    </div>
  );
}
