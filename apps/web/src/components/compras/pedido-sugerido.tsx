'use client';

import { correoProveedor, pedidosSugeridos, type PedidosSugeridos } from '@tallerlab/contracts';
import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { Campo } from '@/components/configuracion/campo';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';

type Grupo = PedidosSugeridos['pedidos'][number];
const RUTA = '/inventario/compras/pedido-sugerido';

export function PedidoSugerido() {
  const { api } = useSesion();
  const [datos, setDatos] = useState<PedidosSugeridos | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void api(RUTA, pedidosSugeridos).then(setDatos, () =>
      setError('No se pudo calcular el pedido.'),
    );
  }, [api]);

  if (error) return <p role="alert">{error}</p>;
  if (!datos) return <p>Cargando el pedido…</p>;
  return (
    <section className="grid gap-4">
      <h2 className="font-heading text-2xl font-semibold">Pedido sugerido</h2>
      {!datos.pedidos.length && !datos.sinProveedor.length && (
        <p>Todos los repuestos alcanzan su mínimo.</p>
      )}
      {datos.pedidos.map((grupo) => (
        <PedidoProveedor key={grupo.proveedor.id} grupo={grupo} />
      ))}
      {datos.sinProveedor.length > 0 && (
        <section className="rounded-xl border bg-card p-4">
          <h3 className="font-heading text-lg font-semibold">Sin proveedor de compra registrado</h3>
          <ul className="mt-2 grid gap-1 text-sm">
            {datos.sinProveedor.map((r) => (
              <li key={r.repuestoId}>
                {r.nombre} · {r.sku} · Faltan {r.cantidad}
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}

function PedidoProveedor({ grupo }: { grupo: Grupo }) {
  const { api } = useSesion();
  const [correo, setCorreo] = useState(grupo.proveedor.correo ?? '');
  const [guardado, setGuardado] = useState(grupo.proveedor.correo ?? '');
  const [cantidades, setCantidades] = useState<Record<string, string>>(() =>
    Object.fromEntries(grupo.repuestos.map((r) => [r.repuestoId, String(r.cantidad)])),
  );
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cantidadesValidas = grupo.repuestos.every((r) => {
    const valor = cantidades[r.repuestoId] ?? '';
    return /^\d+(\.\d{1,2})?$/.test(valor) && Number(valor) <= 100_000;
  });
  const lineas = grupo.repuestos.filter((r) => Number(cantidades[r.repuestoId]) > 0);
  const texto = [
    `Hola, ${grupo.proveedor.nombre}. Quisiéramos pedir estos repuestos:`,
    '',
    ...lineas.map((r) => `• ${cantidades[r.repuestoId]} × ${r.nombre} (SKU ${r.sku})`),
  ].join('\n');
  const mailto = `mailto:${encodeURIComponent(guardado).replace(/%40/g, '@')}?subject=${encodeURIComponent('Pedido de repuestos')}&body=${encodeURIComponent(texto)}`;

  async function guardarCorreo(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setOcupado(true);
    setError(null);
    setAviso(null);
    try {
      const datos = correoProveedor.parse({ correo: correo.trim() || null });
      await api(`/inventario/proveedores/${grupo.proveedor.id}/correo`, z.null(), {
        metodo: 'PATCH',
        cuerpo: datos,
      });
      setGuardado(datos.correo ?? '');
      setAviso('Correo del proveedor guardado.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el correo.');
    } finally {
      setOcupado(false);
    }
  }

  async function copiar() {
    setError(null);
    setAviso(null);
    try {
      await navigator.clipboard.writeText(texto);
      setAviso('Pedido copiado para compartir por WhatsApp.');
    } catch {
      setError('No se pudo copiar. Selecciona el texto del pedido y cópialo manualmente.');
    }
  }

  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4">
      <h3 className="font-heading text-lg font-semibold">{grupo.proveedor.nombre}</h3>
      <ul className="grid gap-2">
        {grupo.repuestos.map((r) => (
          <li
            key={r.repuestoId}
            className="grid items-center gap-1 border-b pb-2 sm:grid-cols-[1fr_auto]"
          >
            <div>
              <p className="font-medium">
                {r.nombre} · {r.sku}
              </p>
              <p className="text-sm text-muted-foreground">
                En stock {r.stock} · Mínimo {r.minimo}
              </p>
            </div>
            <Campo
              etiqueta={`Cantidad a pedir de ${r.nombre}`}
              name={r.repuestoId}
              type="number"
              min={0}
              max={100000}
              step={0.01}
              value={cantidades[r.repuestoId] ?? ''}
              onChange={(e) =>
                setCantidades((actual) => ({ ...actual, [r.repuestoId]: e.target.value }))
              }
            />
          </li>
        ))}
      </ul>
      <form onSubmit={(e) => void guardarCorreo(e)} className="flex flex-wrap items-end gap-2">
        <Campo
          etiqueta="Correo del proveedor"
          name={`correo-${grupo.proveedor.id}`}
          type="email"
          maxLength={254}
          value={correo}
          onChange={(e) => setCorreo(e.target.value)}
        />
        <Button type="submit" variant="outline" disabled={ocupado || correo === guardado}>
          Guardar correo
        </Button>
      </form>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="outline"
          disabled={!cantidadesValidas || !lineas.length}
          onClick={() => void copiar()}
        >
          Copiar para WhatsApp
        </Button>
        {guardado && cantidadesValidas && lineas.length > 0 && (
          <a href={mailto} className="text-sm font-medium underline">
            Abrir borrador de correo
          </a>
        )}
      </div>
      <details>
        <summary className="cursor-pointer text-sm">Ver texto del pedido</summary>
        <pre className="mt-2 whitespace-pre-wrap text-sm">{texto}</pre>
      </details>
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
    </section>
  );
}
