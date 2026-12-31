'use client';

import {
  cotizacionesPaginadas,
  cotizacionTaller,
  estadosCotizacion,
  nuevaCotizacion,
  motoEncontrada,
  type CotizacionTaller,
  type EstadoCotizacion,
  type CanalCotizacion,
  type MotoEncontrada,
  type LineaCotizacion,
} from '@tallerlab/contracts';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { DetalleCotizacion, ESTADO_COTIZACION } from '@/components/cotizaciones/detalle';
import { FormularioRecepcion } from '@/components/recepcion/formulario-recepcion';
import { Paginacion } from '@/components/paginacion';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useLlevarALaVista } from '@/lib/llevar-a-la-vista';
import { useSesion } from '@/lib/sesion';
import { AgregarLinea, CampoCotizacion as Campo, mensaje, select } from './linea-cotizacion';

const API = '/cotizaciones';

export function PanelCotizaciones() {
  const { api } = useSesion();
  const [estado, setEstado] = useState<EstadoCotizacion | ''>('');
  const [pagina, setPagina] = useState(1);
  const [lista, setLista] = useState<z.infer<typeof cotizacionesPaginadas> | null>(null);
  const [refLista, llevarALaLista] = useLlevarALaVista<HTMLDivElement>();
  const [abierta, setAbierta] = useState<CotizacionTaller | null>(null);
  const [conversion, setConversion] = useState<CotizacionTaller | null>(null);
  const [actualizar, setActualizar] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nueva, setNueva] = useState(false);

  useEffect(() => {
    let vigente = true;
    const query = new URLSearchParams({ pagina: String(pagina), ...(estado ? { estado } : {}) });
    api(`${API}?${query}`, cotizacionesPaginadas).then(
      (datos) => {
        if (!vigente) return;
        setLista(datos);
        setAbierta((anterior) =>
          anterior ? (datos.filas.find(({ id }) => id === anterior.id) ?? null) : null,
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
  }, [api, estado, pagina, actualizar]);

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
            setPagina(1);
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
              setPagina(1);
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
        lista?.total === 0 && <p>No hay cotizaciones para este estado.</p>
      )}
      {lista && lista.total > 0 && (
        <div ref={refLista} className="scroll-mt-20 space-y-4">
          <ul className="space-y-2">
            {lista.filas.map((cotizacion) => (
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
          <Paginacion
            nombre="Páginas de cotizaciones"
            pagina={lista.pagina}
            total={lista.total}
            porPagina={lista.porPagina}
            alIr={(nueva) => {
              setPagina(nueva);
              llevarALaLista();
            }}
          />
        </div>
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
        key={vehiculo?.id}
        motoId={vehiculo?.id ?? null}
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
