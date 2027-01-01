'use client';

import {
  movimientoKardex,
  type MovimientoKardex,
  proveedor,
  type Proveedor,
  repuestoInventario,
  repuestosPaginados,
  type RepuestoInventario,
} from '@tallerlab/contracts';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { z } from 'zod';
import { Campo } from '@/components/configuracion/campo';
import { Paginacion, usePaginas } from '@/components/paginacion';
import { Button } from '@/components/ui/button';
import { formatoPesos } from '@/lib/formato';
import { useLlevarALaVista } from '@/lib/llevar-a-la-vista';
import { conCodigo, enFrase, piezaDelCatalogo } from '@/lib/codigos';
import { useSesion } from '@/lib/sesion';
import { CodigosDeRepuesto } from './codigos-de-repuesto';
import { EscanerCodigo } from './escaner-codigo';
import { ImportarInventario } from './importar-inventario';
import { PiezasDeModelos } from './piezas-de-modelos';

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

function Movimientos({ kardex }: { readonly kardex: readonly MovimientoKardex[] }) {
  const { visibles, paginacion } = usePaginas(kardex);
  return (
    <>
      <ul className="flex flex-col gap-1 text-sm">
        {visibles.map((m) => (
          <li key={m.id}>
            {m.tipo} {m.cantidad} a {formatoPesos(m.costoUnitario)}: {m.motivo}
          </li>
        ))}
      </ul>
      <Paginacion nombre="Páginas del kardex" {...paginacion} />
    </>
  );
}

export function PanelInventario() {
  const { api, estado } = useSesion();
  const esAdmin = estado.tipo === 'activa' && estado.sesion.usuario.rol === 'ADMIN';
  // El mecánico solo consulta existencias: sin kardex, entradas ni costos.
  const soloConsulta = estado.tipo === 'activa' && estado.sesion.usuario.rol === 'MECANICO';
  const [busqueda, setBusqueda] = useState('');
  const [lista, setLista] = useState<z.infer<typeof repuestosPaginados> | null>(null);
  /** Lo último que se buscó: pasar de página o recargar no usa lo que se está escribiendo. */
  const [buscado, setBuscado] = useState('');
  const [proveedores, setProveedores] = useState<readonly Proveedor[]>([]);
  const [elegido, setElegido] = useState<RepuestoInventario | null>(null);
  const [kardex, setKardex] = useState<readonly MovimientoKardex[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refLista, llevarALaLista] = useLlevarALaVista<HTMLDivElement>();
  const [refDetalle, llevarAlDetalle] = useLlevarALaVista<HTMLElement>();
  /** Código del repuesto nuevo: se escribe o se lee con la cámara. */
  const [skuNuevo, setSkuNuevo] = useState('');
  const [nombreNuevo, setNombreNuevo] = useState('');
  const [vidaKmNueva, setVidaKmNueva] = useState('');
  const [creados, setCreados] = useState(0);

  const cargar = useCallback(
    (q: string, pagina = 1) => {
      const query = new URLSearchParams({ q, pagina: String(pagina) });
      return api(`/inventario/repuestos/lista?${query}`, repuestosPaginados).then((recibida) => {
        setLista(recibida);
        setBuscado(q);
        return recibida.filas;
      });
    },
    [api],
  );
  const mostrar = useCallback(
    (q: string, pagina?: number) =>
      cargar(q, pagina).then(
        () => undefined,
        () => setError('No se pudo cargar el inventario.'),
      ),
    [cargar],
  );

  useEffect(() => {
    void mostrar('');
    if (soloConsulta) return;
    api('/inventario/proveedores', z.array(proveedor)).then(setProveedores, () => undefined);
  }, [api, mostrar, soloConsulta]);

  async function verKardex(r: RepuestoInventario) {
    setElegido(r);
    setKardex(await api(`/inventario/repuestos/${r.id}/kardex`, z.array(movimientoKardex)));
  }

  /** El detalle queda debajo de la lista: al abrirlo, la pantalla baja hasta él. */
  function abrir(r: RepuestoInventario) {
    llevarAlDetalle();
    verKardex(r).catch(() => setError('No se pudo cargar el kardex.'));
  }

  /** Si el código está en el catálogo de partes, llena el nombre. No cambia uno ya escrito. */
  async function nombrarDesdeCatalogo(codigo: string) {
    if (!codigo.trim() || nombreNuevo.trim()) return;
    // Sin catálogo el nombre se escribe a mano: no es un error que deba ver la persona.
    const pieza = await piezaDelCatalogo(api, codigo).catch(() => null);
    if (pieza) setNombreNuevo((escrito) => escrito || enFrase(pieza.descripcion).slice(0, 120));
  }

  function leerParaNuevo(codigo: string) {
    setSkuNuevo(codigo);
    void nombrarDesdeCatalogo(codigo);
  }

  /** Con la cámara: si el código es de un repuesto, abre su kardex. */
  async function escaneado(codigo: string) {
    setBusqueda(codigo);
    try {
      const encontrados = await cargar(codigo);
      const exacto = conCodigo(encontrados, codigo);
      if (exacto) abrir(exacto);
      if (encontrados.length > 0) return setError(null);
      if (!esAdmin) return setError(`No hay repuestos con el código ${codigo}.`);
      // Un código que no está es un repuesto nuevo: se deja listo para crearlo.
      leerParaNuevo(codigo);
      setError(
        `El código ${codigo} no está en el inventario. Quedó en Nuevo repuesto para crearlo. Si es otro código de un repuesto que ya tienes, abre ese repuesto y agrégalo.`,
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
      await mostrar(buscado, lista?.pagina);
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
        <Link
          href="/taller/inventario/compras"
          className="flex min-h-11 w-fit items-center text-sm font-medium underline md:min-h-0"
        >
          Compras y cuentas por pagar
        </Link>
      )}
      <form
        className="flex flex-wrap gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void mostrar(busqueda);
        }}
      >
        <input
          aria-label="Buscar por código o nombre"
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

      <div ref={refLista} className="flex scroll-mt-20 flex-col gap-4">
        {lista?.total === 0 && (
          <p className="text-muted-foreground">
            {buscado ? 'No hay repuestos con ese dato.' : 'Todavía no hay repuestos.'}
          </p>
        )}
        <ul className="flex flex-col gap-2">
          {lista?.filas.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                disabled={soloConsulta}
                onClick={() => abrir(r)}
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
        {lista && (
          <Paginacion
            nombre="Páginas de inventario"
            pagina={lista.pagina}
            total={lista.total}
            porPagina={lista.porPagina}
            alIr={(pagina) => void mostrar(buscado, pagina).then(llevarALaLista)}
          />
        )}
      </div>

      {elegido && (
        <section
          ref={refDetalle}
          aria-label={`Detalle de ${elegido.nombre}`}
          className="flex scroll-mt-20 flex-col gap-4 rounded-xl bg-card p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-xl font-semibold">{elegido.nombre}</h2>
            <Button type="button" variant="outline" size="sm" onClick={() => setElegido(null)}>
              Cerrar detalle
            </Button>
          </div>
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
          {esAdmin && (
            <CodigosDeRepuesto
              key={`codigos-${elegido.id}`}
              repuesto={elegido}
              alCambiar={(cambiado) => {
                setElegido(cambiado);
                void mostrar(buscado, lista?.pagina);
              }}
            />
          )}
          <h3 className="font-medium">Kardex</h3>
          <Movimientos key={elegido.id} kardex={kardex} />
        </section>
      )}

      {esAdmin && <ImportarInventario alGuardar={() => void mostrar(buscado)} />}

      {esAdmin && (
        <form
          action={async (f) => {
            const sku = skuNuevo.trim();
            const creado = await guardar('/inventario/repuestos', {
              sku,
              nombre: nombreNuevo.trim(),
              precioVenta: numero(f, 'precio'),
              stockMinimo: numero(f, 'minimo'),
              vidaKm: opcional(f, 'vidaKm'),
              vidaDias: opcional(f, 'vidaDias'),
            });
            if (!creado) return;
            setSkuNuevo('');
            setNombreNuevo('');
            setVidaKmNueva('');
            setCreados((n) => n + 1);
            // La lista queda en el recién creado: puede caer en cualquier página.
            setBusqueda(sku);
            await mostrar(sku);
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
                onBlur={() => void nombrarDesdeCatalogo(skuNuevo)}
                required
              />
            </div>
            <EscanerCodigo alLeer={leerParaNuevo} etiqueta="Leer el código del repuesto nuevo" />
          </div>
          <Campo
            etiqueta="Nombre"
            name="nombre"
            value={nombreNuevo}
            onChange={(e) => setNombreNuevo(e.target.value)}
            required
          />
          <PiezasDeModelos
            texto={nombreNuevo}
            version={creados}
            alElegir={(pieza) => {
              setNombreNuevo(pieza.nombre);
              setVidaKmNueva(pieza.vidaKm ? String(pieza.vidaKm) : '');
            }}
          />
          <Campo etiqueta="Precio de venta" name="precio" type="number" min="0" required />
          <Campo etiqueta="Stock mínimo" name="minimo" type="number" min="0" required />
          <Campo
            etiqueta="Se cambia cada (km, opcional)"
            name="vidaKm"
            type="number"
            min="1"
            value={vidaKmNueva}
            onChange={(e) => setVidaKmNueva(e.target.value)}
          />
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
