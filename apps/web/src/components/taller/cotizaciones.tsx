'use client';

import {
  cotizacionTaller,
  lineaCotizacion,
  estadosCotizacion,
  nuevaCotizacion,
  motoEncontrada,
  repuestoInventario,
  PROCEDENCIA_REPUESTO,
  type CotizacionTaller,
  type EstadoCotizacion,
  type CanalCotizacion,
  type MotoEncontrada,
  type LineaCotizacion,
  type RepuestoInventario,
} from '@tallerlab/contracts';
import Link from 'next/link';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { z } from 'zod';
import { DetalleCotizacion, ESTADO_COTIZACION } from '@/components/cotizaciones/detalle';
import { FormularioRecepcion } from '@/components/recepcion/formulario-recepcion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useSesion } from '@/lib/sesion';

const API = '/cotizaciones';
const select = 'h-9 rounded-md border bg-background px-2 text-sm';

function mensaje(fallo: unknown) {
  return fallo instanceof Error ? fallo.message : 'No se pudo completar la acción.';
}

export function PanelCotizaciones() {
  const { api } = useSesion();
  const [estado, setEstado] = useState<EstadoCotizacion | ''>('');
  const [lista, setLista] = useState<CotizacionTaller[]>([]);
  const [abierta, setAbierta] = useState<CotizacionTaller | null>(null);
  const [conversion, setConversion] = useState<CotizacionTaller | null>(null);
  const [actualizar, setActualizar] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nueva, setNueva] = useState(false);

  useEffect(() => {
    let vigente = true;
    api(estado ? `${API}?estado=${estado}` : API, z.array(cotizacionTaller)).then(
      (datos) => {
        if (!vigente) return;
        setLista(datos);
        setAbierta((anterior) =>
          anterior ? (datos.find(({ id }) => id === anterior.id) ?? null) : null,
        );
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
  }, [api, estado, actualizar]);

  if (conversion) {
    return (
      <section className="space-y-5">
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            setConversion(null);
            setActualizar((n) => n + 1);
          }}
        >
          Volver a cotizaciones
        </Button>
        <h1 className="font-heading text-3xl font-semibold">Convertir cotización en orden</h1>
        <DetalleCotizacion cotizacion={conversion} />
        <FormularioRecepcion
          moto={{ ...conversion.moto, descripcion: conversion.vehiculo }}
          cotizacionId={conversion.id}
          servicio="Servicios y repuestos cotizados"
        />
      </section>
    );
  }

  return (
    <div className="space-y-6">
      <h1 className="font-heading text-3xl font-semibold">Cotizaciones</h1>
      <Button type="button" onClick={() => setNueva(!nueva)}>
        {nueva ? 'Cancelar creación' : 'Nueva cotización'}
      </Button>
      {nueva && (
        <CrearCotizacion
          alCrear={(cotizacion) => {
            setNueva(false);
            setEstado('');
            setAbierta(cotizacion);
            setActualizar((n) => n + 1);
          }}
        />
      )}
      <div className="flex flex-wrap items-end gap-3">
        <Campo nombre="Estado">
          <select
            className={select}
            value={estado}
            onChange={(e) => {
              const valor = estadosCotizacion.safeParse(e.target.value);
              setAbierta(null);
              setError(null);
              setCargando(true);
              setEstado(valor.success ? valor.data : '');
            }}
          >
            <option value="">Todos</option>
            {estadosCotizacion.options.map((opcion) => (
              <option key={opcion} value={opcion}>
                {ESTADO_COTIZACION[opcion]}
              </option>
            ))}
          </select>
        </Campo>
        <Button
          variant="outline"
          onClick={() => {
            setError(null);
            setCargando(true);
            setActualizar((n) => n + 1);
          }}
        >
          Actualizar
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {cargando ? (
        <p role="status">Cargando cotizaciones…</p>
      ) : (
        lista.length === 0 && <p>No hay cotizaciones para este estado.</p>
      )}
      {lista.length > 0 && (
        <ul className="space-y-2">
          {lista.map((cotizacion) => (
            <li key={cotizacion.id}>
              <Button
                variant="outline"
                className="w-full justify-between"
                onClick={() => setAbierta(cotizacion)}
              >
                <span>
                  {cotizacion.moto.placa} · {cotizacion.vehiculo}
                </span>
                <span>{ESTADO_COTIZACION[cotizacion.estado]}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      {abierta && (
        <Ficha key={abierta.id} cotizacion={abierta} alConvertir={() => setConversion(abierta)} />
      )}
    </div>
  );
}

function Ficha({
  cotizacion,
  alConvertir,
}: {
  readonly cotizacion: CotizacionTaller;
  readonly alConvertir: () => void;
}) {
  const { api } = useSesion();
  const [mensajeEnvio, setMensajeEnvio] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const enlace = `/cotizacion/${cotizacion.token}`;

  async function enviar(canal: CanalCotizacion) {
    setEnviando(true);
    setMensajeEnvio(null);
    setError(null);
    try {
      await api(`${API}/${cotizacion.id}/enviar`, z.null(), { metodo: 'POST', cuerpo: { canal } });
      setMensajeEnvio(
        canal === 'CORREO' ? 'Cotización enviada por correo.' : 'Cotización enviada por WhatsApp.',
      );
    } catch (fallo) {
      setError(mensaje(fallo));
    } finally {
      setEnviando(false);
    }
  }

  async function copiar() {
    setError(null);
    try {
      await navigator.clipboard.writeText(new URL(enlace, window.location.origin).href);
      setMensajeEnvio('Enlace copiado.');
    } catch {
      setError('Abre la vista del cliente para copiar la dirección.');
    }
  }

  return (
    <section aria-label="Detalle de la cotización" className="space-y-4 rounded-md border p-4">
      <h2 className="font-heading text-xl font-semibold">
        {cotizacion.moto.placa} · {cotizacion.vehiculo}
      </h2>
      <DetalleCotizacion cotizacion={cotizacion} />
      <div className="flex flex-wrap items-center gap-2">
        <a href={enlace} target="_blank" rel="noreferrer" className="text-sm underline">
          Vista del cliente
        </a>
        {cotizacion.estado === 'ENVIADA' && (
          <>
            <Button variant="outline" onClick={() => void copiar()}>
              Copiar enlace
            </Button>
            <Button variant="outline" disabled={enviando} onClick={() => void enviar('CORREO')}>
              Enviar por correo
            </Button>
            <Button variant="outline" disabled={enviando} onClick={() => void enviar('WHATSAPP')}>
              Enviar por WhatsApp
            </Button>
          </>
        )}
        {cotizacion.estado === 'ACEPTADA' && (
          <Button onClick={alConvertir}>Convertir en orden</Button>
        )}
        {cotizacion.ordenId && (
          <Link className="text-sm underline" href={`/taller/ordenes/${cotizacion.ordenId}`}>
            Ver orden
          </Link>
        )}
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      {mensajeEnvio && <p role="status">{mensajeEnvio}</p>}
    </section>
  );
}

function CrearCotizacion({
  alCrear,
}: {
  readonly alCrear: (cotizacion: CotizacionTaller) => void;
}) {
  const { api } = useSesion();
  const [vehiculo, setVehiculo] = useState<MotoEncontrada | null>(null);
  const [lineas, setLineas] = useState<LineaCotizacion[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function buscar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const placa = String(new FormData(e.currentTarget).get('placa')).trim();
    setVehiculo(null);
    setError(null);
    try {
      setVehiculo(await api(`/motos/buscar?placa=${encodeURIComponent(placa)}`, motoEncontrada));
    } catch (fallo) {
      setError(mensaje(fallo));
    }
  }

  async function crear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulario = new FormData(e.currentTarget);
    const datos = nuevaCotizacion.safeParse({
      motoId: vehiculo?.id,
      vigenciaDias: Number(formulario.get('vigencia')),
      notas: formulario.get('notas'),
      lineas,
    });
    if (!datos.success) {
      setError('Selecciona un vehículo y agrega al menos una línea válida.');
      return;
    }
    setError(null);
    setOcupado(true);
    try {
      alCrear(await api(API, cotizacionTaller, { metodo: 'POST', cuerpo: datos.data }));
    } catch (fallo) {
      setError(mensaje(fallo));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className="space-y-4 rounded-md border p-4">
      <h2 className="font-heading text-xl font-semibold">Preparar cotización</h2>
      <form onSubmit={(e) => void buscar(e)} className="flex flex-wrap items-end gap-2">
        <Campo nombre="Placa del vehículo">
          <Input name="placa" required maxLength={10} />
        </Campo>
        <Button type="submit" variant="outline">
          Buscar vehículo
        </Button>
      </form>
      {vehiculo && (
        <p role="status">
          {vehiculo.placa} · {vehiculo.marca} {vehiculo.modelo}
        </p>
      )}
      <AgregarLinea
        agregar={(linea) => setLineas((actual) => [...actual, linea])}
        bloqueada={lineas.length >= 30 || ocupado}
      />
      <ul className="space-y-1">
        {lineas.map((linea, i) => (
          <li key={i} className="flex items-center justify-between gap-3 text-sm">
            <span>
              {linea.cantidad} × {linea.descripcion} ·{' '}
              {linea.precioUnitario.toLocaleString('es-CO')} COP por unidad
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-label={`Quitar línea ${i + 1}`}
              onClick={() => setLineas((actual) => actual.filter((_, indice) => i !== indice))}
            >
              Quitar
            </Button>
          </li>
        ))}
      </ul>
      <form onSubmit={(e) => void crear(e)} className="space-y-3">
        <Campo nombre="Vigencia en días">
          <Input name="vigencia" type="number" min={1} max={90} defaultValue={7} required />
        </Campo>
        <Campo nombre="Notas">
          <textarea name="notas" maxLength={1000} className="rounded-md border bg-background p-2" />
        </Campo>
        <Button type="submit" disabled={ocupado || lineas.length === 0 || !vehiculo}>
          Crear cotización
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}

function AgregarLinea({
  agregar,
  bloqueada,
}: {
  readonly agregar: (linea: LineaCotizacion) => void;
  readonly bloqueada: boolean;
}) {
  const { api } = useSesion();
  const [origen, setOrigen] = useState('MANO_OBRA');
  const [busqueda, setBusqueda] = useState('');
  const [repuestos, setRepuestos] = useState<RepuestoInventario[]>([]);
  const [seleccion, setSeleccion] = useState<RepuestoInventario | null>(null);
  const [descripcion, setDescripcion] = useState('');
  const [precio, setPrecio] = useState('');
  const [error, setError] = useState<string | null>(null);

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
    const campos = new FormData(e.currentTarget);
    const datos = {
      descripcion,
      cantidad: Number(campos.get('cantidad')),
      precioUnitario: origen === 'TRAIDO_POR_CLIENTE' ? 0 : Number(precio),
      ...(origen === 'MANO_OBRA'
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
    e.currentTarget.reset();
  }

  return (
    <form onSubmit={anadir} className="space-y-3 border-y py-3">
      <Campo nombre="Tipo de línea">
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
      </Campo>
      {origen === 'INVENTARIO' && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-end gap-2">
            <Campo nombre="Repuesto o SKU">
              <Input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
            </Campo>
            <Button type="button" variant="outline" onClick={() => void buscar()}>
              Buscar repuesto
            </Button>
          </div>
          {repuestos.length > 0 && (
            <Campo nombre="Repuesto de inventario">
              <select
                className={select}
                required
                value={seleccion?.id ?? ''}
                onChange={(e) => {
                  const repuesto = repuestos.find(({ id }) => id === e.target.value);
                  setSeleccion(repuesto ?? null);
                  setDescripcion(repuesto?.nombre ?? '');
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
            </Campo>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <Campo nombre="Descripción">
          <Input
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            required
            maxLength={160}
          />
        </Campo>
        <Campo nombre="Cantidad">
          <Input
            name="cantidad"
            type="number"
            min={0.01}
            max={10000}
            step={0.01}
            defaultValue={1}
            required
          />
        </Campo>
        <Campo nombre="Precio por unidad (COP)">
          <Input
            type="number"
            min={0}
            max={100000000}
            step={0.01}
            value={origen === 'TRAIDO_POR_CLIENTE' ? '0' : precio}
            onChange={(e) => setPrecio(e.target.value)}
            readOnly={origen === 'TRAIDO_POR_CLIENTE'}
            required
          />
        </Campo>
        <Button type="submit" variant="outline" disabled={bloqueada}>
          Agregar línea
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </form>
  );
}

function Campo({ nombre, children }: { readonly nombre: string; readonly children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span>{nombre}</span>
      {children}
    </label>
  );
}
