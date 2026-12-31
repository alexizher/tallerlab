'use client';

import { type RepuestoInventario, repuestoInventario } from '@tallerlab/contracts';
import { useState, type FormEvent } from 'react';
import { Campo } from '@/components/configuracion/campo';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';
import { EscanerCodigo } from './escaner-codigo';

/** Los códigos con los que también se encuentra el repuesto: otra marca, otra caja, otro proveedor. */
export function CodigosDeRepuesto({
  repuesto,
  alCambiar,
}: {
  readonly repuesto: RepuestoInventario;
  readonly alCambiar: (repuesto: RepuestoInventario) => void;
}) {
  const { api } = useSesion();
  const [codigo, setCodigo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ruta = `/inventario/repuestos/${repuesto.id}/codigos`;

  async function guardar(peticion: () => Promise<RepuestoInventario>): Promise<boolean> {
    setOcupado(true);
    setError(null);
    try {
      alCambiar(await peticion());
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el código.');
      return false;
    } finally {
      setOcupado(false);
    }
  }

  async function agregar(nuevo: string) {
    const guardado = await guardar(() =>
      api(ruta, repuestoInventario, { metodo: 'POST', cuerpo: { codigo: nuevo.trim() } }),
    );
    // Si no se guardó, queda escrito para corregirlo.
    setCodigo(guardado ? '' : nuevo);
  }

  const quitar = (viejo: string) =>
    guardar(() =>
      api(`${ruta}?${new URLSearchParams({ codigo: viejo })}`, repuestoInventario, {
        metodo: 'DELETE',
      }),
    );

  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        void agregar(codigo);
      }}
      className="flex flex-col gap-2"
    >
      <h3 className="font-medium">Otros códigos de barras</h3>
      <p className="text-sm text-muted-foreground">
        Si el mismo repuesto llega con otro código, agrégalo aquí. El lector lo encuentra con
        cualquiera, además de {repuesto.sku}.
      </p>
      {repuesto.codigos.length > 0 && (
        <ul aria-label="Códigos adicionales" className="flex flex-wrap gap-2">
          {repuesto.codigos.map((c) => (
            <li
              key={c}
              className="flex min-w-0 items-center gap-1 rounded-lg border py-0.5 pr-0.5 pl-3 text-sm"
            >
              <span className="min-w-0 break-all">{c}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={ocupado}
                aria-label={`Quitar el código ${c}`}
                onClick={() => void quitar(c)}
              >
                Quitar
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <Campo
            etiqueta="Código nuevo"
            name="codigoAdicional"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            maxLength={60}
            required
          />
        </div>
        <EscanerCodigo
          alLeer={(leido) => void agregar(leido)}
          etiqueta="Leer otro código del repuesto"
        />
        <Button type="submit" variant="outline" disabled={ocupado}>
          Agregar código
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}
