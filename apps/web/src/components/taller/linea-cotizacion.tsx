'use client';

import {
  lineaCotizacion,
  type LineaCotizacion,
  type PiezaSugerida,
  PROCEDENCIA_REPUESTO,
  type RepuestoInventario,
  repuestoInventario,
} from '@tallerlab/contracts';
import { useState, type FormEvent, type ReactNode } from 'react';
import { z } from 'zod';
import { CobrosAnteriores } from '@/components/propuestas/cobros-anteriores';
import { datosDePieza } from '@/components/propuestas/proponer-repuesto';
import { SugerenciasPieza } from '@/components/propuestas/sugerencias-pieza';
import { SugerenciasTrabajo } from '@/components/propuestas/sugerencias-trabajo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSesion } from '@/lib/sesion';

const MAX_DESCRIPCION = 160;
export const select = 'h-9 rounded-md border bg-background px-2 text-sm';

type PiezaInventario = Pick<RepuestoInventario, 'id' | 'nombre' | 'sku' | 'precioVenta'>;

export function mensaje(fallo: unknown) {
  return fallo instanceof Error ? fallo.message : 'No se pudo completar la acción.';
}

export function AgregarLinea({
  motoId,
  agregar,
  bloqueada,
}: {
  /** Con el vehículo escogido salen las piezas y los precios de su modelo. */
  readonly motoId: string | null;
  readonly agregar: (linea: LineaCotizacion) => void;
  readonly bloqueada: boolean;
}) {
  const { api } = useSesion();
  const [origen, setOrigen] = useState('MANO_OBRA');
  const [busqueda, setBusqueda] = useState('');
  const [repuestos, setRepuestos] = useState<readonly PiezaInventario[]>([]);
  const [seleccion, setSeleccion] = useState<PiezaInventario | null>(null);
  const [descripcion, setDescripcion] = useState('');
  const [precio, setPrecio] = useState('');
  /** Lo último que se escogió de una lista: mientras no se cambie, no se vuelve a sugerir. */
  const [elegida, setElegida] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const [error, setError] = useState<string | null>(null);
  const esManoObra = origen === 'MANO_OBRA';
  const delCliente = origen === 'TRAIDO_POR_CLIENTE';
  const sugiere = motoId !== null && (descripcion !== elegida || !descripcion);

  function escribir(nombre: string) {
    const texto = nombre.slice(0, MAX_DESCRIPCION);
    setDescripcion(texto);
    setElegida(texto);
  }

  /** Lo que está en inventario se cotiza de ahí, salvo que la pieza la traiga el cliente. */
  function usarInventario(pieza: PiezaInventario) {
    escribir(pieza.nombre);
    if (delCliente) return;
    setOrigen('INVENTARIO');
    setRepuestos([pieza]);
    setSeleccion(pieza);
    setPrecio(String(pieza.precioVenta));
  }

  function usarCatalogo(pieza: PiezaSugerida) {
    setCantidad(String(pieza.cantidad));
    if (pieza.repuesto) usarInventario({ ...pieza.repuesto, sku: pieza.codigo });
    else escribir(datosDePieza(pieza).descripcion);
  }

  async function buscar() {
    if (!busqueda.trim()) return;
    setError(null);
    setSeleccion(null);
    try {
      const datos = await api(
        `/inventario/repuestos?q=${encodeURIComponent(busqueda.trim())}`,
        z.array(repuestoInventario),
      );
      setRepuestos(datos);
      if (datos.length === 0) setError('No se encontraron repuestos.');
    } catch (fallo) {
      setError(mensaje(fallo));
    }
  }

  function anadir(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = {
      descripcion,
      cantidad: Number(cantidad),
      precioUnitario: delCliente ? 0 : Number(precio),
      ...(esManoObra
        ? { tipo: 'MANO_OBRA' }
        : {
            tipo: 'REPUESTO',
            procedencia: origen,
            ...(seleccion ? { repuestoId: seleccion.id } : {}),
          }),
    };
    const resultado = lineaCotizacion.safeParse(datos);
    if (!resultado.success) {
      setError(resultado.error.issues[0]?.message ?? 'Revisa los datos de la línea.');
      return;
    }
    agregar(resultado.data);
    setError(null);
    setDescripcion('');
    setPrecio('');
    setSeleccion(null);
    setElegida('');
    setCantidad('1');
  }

  return (
    <form onSubmit={anadir} className="space-y-3 border-y py-3">
      <CampoCotizacion nombre="Tipo de línea">
        <select
          value={origen}
          className={select}
          onChange={(e) => {
            setOrigen(e.target.value);
            setSeleccion(null);
            setError(null);
          }}
        >
          <option value="MANO_OBRA">Mano de obra</option>
          {Object.entries(PROCEDENCIA_REPUESTO).map(([valor, nombre]) => (
            <option value={valor} key={valor}>
              {nombre}
            </option>
          ))}
        </select>
      </CampoCotizacion>
      {origen === 'INVENTARIO' && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-end gap-2">
            <CampoCotizacion nombre="Repuesto o SKU">
              <Input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
            </CampoCotizacion>
            <Button type="button" variant="outline" onClick={() => void buscar()}>
              Buscar repuesto
            </Button>
          </div>
          {repuestos.length > 0 && (
            <CampoCotizacion nombre="Repuesto de inventario">
              <select
                className={select}
                required
                value={seleccion?.id ?? ''}
                onChange={(e) => {
                  const repuesto = repuestos.find(({ id }) => id === e.target.value);
                  setSeleccion(repuesto ?? null);
                  escribir(repuesto?.nombre ?? '');
                  setPrecio(repuesto ? String(repuesto.precioVenta) : '');
                }}
              >
                <option value="">Selecciona un repuesto</option>
                {repuestos.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.nombre} · {r.sku}
                  </option>
                ))}
              </select>
            </CampoCotizacion>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <CampoCotizacion nombre="Descripción">
          <Input
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            required
            maxLength={MAX_DESCRIPCION}
          />
        </CampoCotizacion>
        <CampoCotizacion nombre="Cantidad">
          <Input
            name="cantidad"
            type="number"
            min={0.01}
            max={10000}
            step={0.01}
            value={cantidad}
            onChange={(e) => setCantidad(e.target.value)}
            required
          />
        </CampoCotizacion>
        <CampoCotizacion nombre="Precio por unidad (COP)">
          <Input
            type="number"
            min={0}
            max={100000000}
            step={0.01}
            value={delCliente ? '0' : precio}
            onChange={(e) => setPrecio(e.target.value)}
            readOnly={delCliente}
            required
          />
        </CampoCotizacion>
        <Button type="submit" variant="outline" disabled={bloqueada}>
          Agregar línea
        </Button>
      </div>
      {sugiere && esManoObra && (
        <SugerenciasTrabajo motoId={motoId} texto={descripcion} alElegir={escribir} />
      )}
      {sugiere && !esManoObra && origen !== 'INVENTARIO' && (
        <SugerenciasPieza
          motoId={motoId}
          texto={descripcion}
          alElegirFicha={(pieza) => escribir(pieza.nombre)}
          alElegirInventario={usarInventario}
          alElegirCatalogo={usarCatalogo}
        />
      )}
      {motoId && !delCliente && origen !== 'INVENTARIO' && !precio && (
        <CobrosAnteriores
          motoId={motoId}
          tipo={esManoObra ? 'MANO_OBRA' : 'REPUESTO'}
          descripcion={descripcion}
          alElegirPrecio={(valor) => setPrecio(String(valor))}
        />
      )}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

export function CampoCotizacion({
  nombre,
  children,
}: {
  readonly nombre: string;
  readonly children: ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span>{nombre}</span>
      {children}
    </label>
  );
}
