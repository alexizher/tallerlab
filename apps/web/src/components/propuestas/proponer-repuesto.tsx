'use client';

import {
  GARANTIA_INSTALACION,
  MAX_FOTOS_PROPUESTA,
  nuevaPropuesta,
  nuevoRepuestoOrden,
  PROCEDENCIA_REPUESTO,
  procedenciaRepuesto,
  repuestoInventario,
  resumenOrden,
  type PiezaSugerida,
  type ProcedenciaRepuesto,
  type RepuestoInventario,
  type VidaRepuestoOrden,
} from '@tallerlab/contracts';
import { useState } from 'react';
import { z } from 'zod';
import { Campo } from '@/components/configuracion/campo';
import { Button } from '@/components/ui/button';
import { useCola } from '@/lib/cola';
import { BuscarEnCatalogo } from './buscar-en-catalogo';
import { EscanerCodigo } from '@/components/taller/escaner-codigo';
import { conCodigo, enFrase, piezaDelCatalogo } from '@/lib/codigos';
import { reducirImagenes } from '@/lib/reducir-imagen';
import { useSesion } from '@/lib/sesion';
import { CamposVida, leerVida } from './campos-vida';
import { CobrosAnteriores } from './cobros-anteriores';
import { MotivoDeFicha } from './motivo-de-ficha';
import type { PiezaDeFicha } from './sugerencias';
import { SugerenciasPieza } from './sugerencias-pieza';
import { SugerenciasTrabajo } from './sugerencias-trabajo';

const MAX_DESCRIPCION = 120;
const SIN_CAMBIO = { vidaKm: null, vidaTiempo: null, vidaUnidad: 'DIAS' } satisfies Pick<
  VidaRepuestoOrden,
  'vidaKm' | 'vidaTiempo' | 'vidaUnidad'
>;

/** Lo que llena una pieza del catálogo: el nombre del inventario si lo tiene, si no el del PDF. */
export function datosDePieza(pieza: PiezaSugerida) {
  const delCatalogo = `${enFrase(pieza.descripcion)} (${pieza.codigo})`;
  return {
    descripcion: (pieza.repuesto?.nombre ?? delCatalogo).slice(0, MAX_DESCRIPCION),
    cantidad: String(pieza.cantidad),
    precio: pieza.repuesto ? String(pieza.repuesto.precioVenta) : '',
    repuestoId: pieza.repuesto?.id ?? null,
  };
}

export function ProponerRepuesto({
  ordenId,
  motoId,
  km,
  version,
  alProponer,
}: {
  ordenId: string;
  motoId: string;
  km: number;
  version: number;
  alProponer: () => void;
}) {
  const { api } = useSesion();
  const { enviarOEncolar } = useCola();
  const [modo, setModo] = useState<'orden' | 'propuesta' | null>(null);
  const directa = modo === 'orden';
  const [fotos, setFotos] = useState<readonly File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [tipo, setTipo] = useState<'REPUESTO' | 'MANO_OBRA'>('REPUESTO');
  const esManoObra = tipo === 'MANO_OBRA';
  const [catalogo, setCatalogo] = useState(false);
  const [descripcion, setDescripcion] = useState('');
  /** Lo último que se escogió de una lista: mientras no se cambie, no se vuelve a sugerir. */
  const [elegida, setElegida] = useState('');
  const [marca, setMarca] = useState('');
  const [motivo, setMotivo] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const [precio, setPrecio] = useState('');
  const [repuestoId, setRepuestoId] = useState<string | null>(null);
  const [pagoAnticipado, setPagoAnticipado] = useState(false);
  const [piezaEnTaller, setPiezaEnTaller] = useState(false);
  const [procedencia, setProcedencia] = useState<ProcedenciaRepuesto>('COMPRADO_FUERA');
  const [vida, setVida] =
    useState<Pick<VidaRepuestoOrden, 'vidaKm' | 'vidaTiempo' | 'vidaUnidad'>>(SIN_CAMBIO);
  const [busqueda, setBusqueda] = useState('');
  const [resultados, setResultados] = useState<RepuestoInventario[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const delCliente = !esManoObra && procedencia === 'TRAIDO_POR_CLIENTE';

  function cambiarProcedencia(valor: ProcedenciaRepuesto) {
    setProcedencia(valor);
    setPiezaEnTaller(false);
    setRepuestoId(null);
    setResultados(null);
    setCatalogo(false);
  }

  function escribir(nombre: string) {
    const texto = nombre.slice(0, MAX_DESCRIPCION);
    setDescripcion(texto);
    setElegida(texto);
  }

  /** Borrar el nombre borra lo que se llenó con él: la siguiente pieza no hereda marca ni vida. */
  function cambiarDescripcion(texto: string) {
    setDescripcion(texto);
    if (texto) return;
    setElegida('');
    setMarca('');
    setVida(SIN_CAMBIO);
    setMotivo('');
  }

  function usarFicha(pieza: PiezaDeFicha) {
    escribir(pieza.nombre);
    setMarca(pieza.marca ?? '');
    setVida({ ...SIN_CAMBIO, vidaKm: pieza.vidaKm });
  }

  function usarInventario(
    pieza: Pick<RepuestoInventario, 'id' | 'nombre' | 'precioVenta' | 'vidaKm' | 'vidaDias'> & {
      readonly marca?: string | null;
    },
  ) {
    escribir(pieza.nombre);
    // Si la trae el cliente sirven el nombre y la vida; ni el precio ni el stock son del taller.
    if (delCliente) {
      setMarca(pieza.marca ?? '');
    } else {
      setProcedencia('INVENTARIO');
      setPrecio(String(pieza.precioVenta));
      setRepuestoId(pieza.id);
    }
    setVida({ vidaKm: pieza.vidaKm, vidaTiempo: pieza.vidaDias, vidaUnidad: 'DIAS' });
    setResultados(null);
    setCatalogo(false);
  }

  const consultarInventario = (texto: string) =>
    api(`/inventario/repuestos?q=${encodeURIComponent(texto.trim())}`, z.array(repuestoInventario));

  async function buscarInventario() {
    setBuscando(true);
    setError(null);
    try {
      const encontrados = await consultarInventario(busqueda);
      // Un lector USB escribe el código y Enter: si es de un repuesto, no hay nada que escoger.
      const exacto = conCodigo(encontrados, busqueda);
      if (exacto) usarInventario(exacto);
      else setResultados(encontrados);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo consultar el inventario');
    } finally {
      setBuscando(false);
    }
  }

  function usarPieza(pieza: PiezaSugerida) {
    if (pieza.repuesto) {
      usarInventario(pieza.repuesto);
      setCantidad(String(pieza.cantidad));
      return;
    }
    if (!delCliente) cambiarProcedencia('COMPRADO_FUERA');
    const datos = datosDePieza(pieza);
    escribir(datos.descripcion);
    setMarca('');
    setVida(SIN_CAMBIO);
    setCantidad(datos.cantidad);
    setPrecio(datos.precio);
    setRepuestoId(datos.repuestoId);
    setCatalogo(false);
  }

  /** Con la cámara: primero el inventario del taller y, si no está, el catálogo de partes. */
  async function escaneado(codigo: string) {
    setBuscando(true);
    setError(null);
    try {
      const repuesto = conCodigo(await consultarInventario(codigo), codigo);
      if (repuesto) return usarInventario(repuesto);
      const pieza = await piezaDelCatalogo(api, codigo);
      if (pieza) return usarPieza({ ...pieza, ref: '', cantidad: 1, repuesto: null });
      setError(`El código ${codigo} no está en el inventario ni en el catálogo de partes.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo buscar el código leído.');
    } finally {
      setBuscando(false);
    }
  }

  async function enviar(formulario: FormData) {
    setEnviando(true);
    setError(null);
    const descripcion = String(formulario.get('descripcion')).trim();
    const pieza = esManoObra
      ? {}
      : {
          procedencia,
          repuestoId: repuestoId ?? undefined,
          marca: procedencia === 'INVENTARIO' ? undefined : marca.trim() || undefined,
          vida: leerVida(formulario),
        };
    const linea = {
      ...pieza,
      descripcion,
      cantidad: Number(formulario.get('cantidad')),
      precioUnitario: delCliente ? 0 : Number(formulario.get('precio')),
    };
    try {
      if (directa) {
        const datos = nuevoRepuestoOrden.parse({ ...linea, version });
        await api(`/ordenes/${ordenId}/repuestos`, resumenOrden, { metodo: 'POST', cuerpo: datos });
      } else {
        const propuesta = nuevaPropuesta.parse({
          ...linea,
          tipo,
          motivo: motivo.trim(),
          requierePagoAnticipado: pagoAnticipado && !esManoObra && !delCliente,
          piezaEnTaller: piezaEnTaller && delCliente,
        });
        const datos = new FormData();
        datos.append('datos', JSON.stringify(propuesta));
        fotos.forEach((f, i) => datos.append(`foto_${i}`, f));
        // Sin red, la cotización queda en la tablet con sus fotos y se envía al volver.
        await enviarOEncolar(
          `Cotización: ${descripcion}`,
          `/ordenes/${ordenId}/propuestas`,
          z.object({ id: z.string() }),
          { metodo: 'POST', cuerpo: datos },
        );
      }
      setModo(null);
      setFotos([]);
      escribir('');
      setMarca('');
      setMotivo('');
      setCantidad('1');
      setPrecio('');
      cambiarProcedencia('COMPRADO_FUERA');
      setVida(SIN_CAMBIO);
      setPagoAnticipado(false);
      alProponer();
    } catch (e) {
      setError(
        e instanceof z.ZodError
          ? (e.issues[0]?.message ?? 'Revisa los datos de la pieza')
          : e instanceof Error
            ? e.message
            : 'No se pudo guardar',
      );
    } finally {
      setEnviando(false);
    }
  }

  if (!modo) {
    return (
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="lg" onClick={() => setModo('propuesta')}>
          Cotizar repuesto o mano de obra
        </Button>
        <Button
          variant="outline"
          size="lg"
          onClick={() => {
            setTipo('REPUESTO');
            setModo('orden');
          }}
        >
          Agregar repuesto a la orden
        </Button>
      </div>
    );
  }

  return (
    <form action={enviar} className="grid gap-4 rounded-xl bg-card p-5 sm:grid-cols-2">
      <h3 className="font-heading text-lg font-semibold sm:col-span-2">
        {directa ? 'Agregar repuesto a la orden' : 'Cotizar al cliente'}
      </h3>
      {directa && (
        <p className="text-sm text-muted-foreground sm:col-span-2">
          Usa esta opción cuando el cliente ya autorizó la instalación y el precio.
        </p>
      )}
      {!directa && (
        <div
          role="group"
          aria-label="Qué se cotiza"
          className="flex rounded-lg bg-muted p-1 sm:col-span-2"
        >
          {(
            [
              ['REPUESTO', 'Repuesto'],
              ['MANO_OBRA', 'Mano de obra'],
            ] as const
          ).map(([valor, nombre]) => (
            <button
              key={valor}
              type="button"
              aria-pressed={tipo === valor}
              onClick={() => setTipo(valor)}
              className={
                tipo === valor
                  ? 'flex-1 rounded-md bg-card py-2 text-sm font-semibold shadow-sm'
                  : 'flex-1 rounded-md py-2 text-sm'
              }
            >
              {nombre}
            </button>
          ))}
        </div>
      )}
      {!esManoObra && (
        <label className="flex flex-col gap-1.5 text-sm font-medium sm:col-span-2">
          Procedencia
          <select
            value={procedencia}
            onChange={(e) => cambiarProcedencia(procedenciaRepuesto.parse(e.target.value))}
            className="rounded-md border bg-background px-3 py-2"
          >
            {procedenciaRepuesto.options.map((opcion) => (
              <option key={opcion} value={opcion}>
                {PROCEDENCIA_REPUESTO[opcion]}
              </option>
            ))}
          </select>
        </label>
      )}
      {!esManoObra && procedencia === 'INVENTARIO' && (
        <div className="flex flex-col gap-2 sm:col-span-2">
          <div className="flex items-end gap-2">
            <Campo
              etiqueta="Nombre o código"
              name="buscarInventario"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void buscarInventario();
                }
              }}
            />
            <Button
              type="button"
              variant="outline"
              disabled={buscando}
              onClick={() => void buscarInventario()}
            >
              Buscar en inventario
            </Button>
          </div>
          {resultados?.length === 0 && (
            <p className="text-sm">No hay repuestos con esa búsqueda.</p>
          )}
          {resultados?.map((pieza) => (
            <Button
              key={pieza.id}
              type="button"
              variant="outline"
              className="self-start"
              onClick={() => usarInventario(pieza)}
            >
              {pieza.nombre} ({pieza.sku})
            </Button>
          ))}
        </div>
      )}
      {!esManoObra && (
        <div className="flex flex-col gap-2 sm:col-span-2">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              aria-expanded={catalogo}
              onClick={() => setCatalogo((v) => !v)}
            >
              {catalogo ? 'Cerrar el catálogo' : 'Buscar en el catálogo de partes'}
            </Button>
            <EscanerCodigo
              alLeer={(codigo) => void escaneado(codigo)}
              etiqueta="Leer el código del repuesto"
            />
          </div>
          {catalogo && <BuscarEnCatalogo motoId={motoId} alElegir={usarPieza} />}
        </div>
      )}
      <Campo
        etiqueta={esManoObra ? 'Qué trabajo' : 'Qué se necesita'}
        value={descripcion}
        onChange={(e) => cambiarDescripcion(e.target.value)}
        readOnly={!esManoObra && procedencia === 'INVENTARIO'}
        maxLength={MAX_DESCRIPCION}
        name="descripcion"
        placeholder={esManoObra ? 'Reparación de motor' : 'Pastillas de freno delanteras'}
        required
        minLength={3}
        className="sm:col-span-2"
      />
      {esManoObra && (descripcion !== elegida || !descripcion) && (
        <SugerenciasTrabajo motoId={motoId} texto={descripcion} alElegir={escribir} />
      )}
      {!esManoObra && procedencia !== 'INVENTARIO' && (descripcion !== elegida || !descripcion) && (
        <SugerenciasPieza
          motoId={motoId}
          texto={descripcion}
          alElegirFicha={usarFicha}
          alElegirInventario={usarInventario}
          alElegirCatalogo={usarPieza}
        />
      )}
      {(esManoObra || procedencia !== 'INVENTARIO') && (
        <CobrosAnteriores
          motoId={motoId}
          tipo={tipo}
          descripcion={descripcion}
          alElegirPrecio={delCliente || precio ? undefined : (valor) => setPrecio(String(valor))}
          alElegirMarca={esManoObra || marca ? undefined : setMarca}
        />
      )}
      {!esManoObra && procedencia !== 'INVENTARIO' && (
        <Campo
          etiqueta="Marca"
          ayuda={delCliente ? 'Déjala vacía si no se ve en la pieza.' : undefined}
          name="marca"
          maxLength={80}
          value={marca}
          onChange={(e) => setMarca(e.target.value)}
          required={!delCliente}
        />
      )}
      <Campo
        etiqueta="Cantidad"
        name="cantidad"
        type="number"
        min={0.01}
        max={100}
        step={0.01}
        value={cantidad}
        onChange={(e) => setCantidad(e.target.value)}
        required
      />
      <Campo
        etiqueta="Precio por unidad (pesos)"
        name="precio"
        type="number"
        min={0}
        step={1}
        value={delCliente ? '0' : precio}
        readOnly={delCliente}
        max={50_000_000}
        onChange={(e) => setPrecio(e.target.value)}
        required
      />
      {!esManoObra && (
        <fieldset className="flex flex-wrap gap-3 sm:col-span-2">
          <legend className="mb-1 font-medium">Cambio programado</legend>
          <p className="basis-full text-sm text-muted-foreground">
            Deja vacíos los kilómetros y el tiempo si no requiere cambio programado.
          </p>
          <CamposVida key={elegida} vida={vida} />
        </fieldset>
      )}
      {delCliente && <p className="text-sm sm:col-span-2">{GARANTIA_INSTALACION}</p>}
      {!directa && (
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <label htmlFor="motivo" className="text-sm font-medium">
            {esManoObra ? 'Por qué hace falta (opcional)' : 'Por qué hace falta'}
          </label>
          <textarea
            id="motivo"
            name="motivo"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            maxLength={500}
            required={!esManoObra}
            minLength={esManoObra ? undefined : 5}
            rows={3}
            placeholder="Lo que el cliente va a leer: qué encontraste y qué pasa si no se cambia."
            className="rounded-md border border-input bg-transparent px-3 py-2 text-sm"
          />
        </div>
      )}
      {!directa && !esManoObra && (
        <MotivoDeFicha
          motoId={motoId}
          km={km}
          descripcion={descripcion}
          motivo={motivo}
          alElegir={setMotivo}
        />
      )}
      {!directa && delCliente && (
        <label className="flex cursor-pointer items-start gap-3 rounded-md bg-muted p-3 text-sm sm:col-span-2">
          <input
            type="checkbox"
            checked={piezaEnTaller}
            onChange={(e) => setPiezaEnTaller(e.target.checked)}
            className="mt-0.5 size-5"
          />
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">La pieza ya está en el taller</span>
            <span className="text-muted-foreground">
              Si no la marcas, la orden espera hasta que el cliente la entregue.
            </span>
          </span>
        </label>
      )}
      {!directa && !esManoObra && !delCliente && (
        <label className="flex cursor-pointer items-start gap-3 rounded-md bg-muted p-3 text-sm sm:col-span-2">
          <input
            type="checkbox"
            checked={pagoAnticipado}
            onChange={(e) => setPagoAnticipado(e.target.checked)}
            className="mt-0.5 size-5"
          />
          <span className="flex flex-col gap-0.5">
            <span className="font-medium">Pedir pago anticipado</span>
            <span className="text-muted-foreground">
              El cliente paga el repuesto antes de que lo pidas. Queda aprobado cuando mostrador
              confirme el pago.
            </span>
          </span>
        </label>
      )}
      {!directa && (
        <label className="flex cursor-pointer flex-col gap-1 rounded-md bg-muted p-3 text-sm sm:col-span-2">
          <span className="font-medium">
            Fotos de la evidencia ({fotos.length} de {MAX_FOTOS_PROPUESTA})
          </span>
          <span className="text-muted-foreground">
            {esManoObra
              ? 'Opcional para mano de obra.'
              : 'Al menos una. Muestra la pieza gastada o dañada.'}
          </span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            className="sr-only"
            onChange={(e) => {
              const nuevas = Array.from(e.target.files ?? []);
              void reducirImagenes(nuevas).then((reducidas) =>
                setFotos((actual) => [...actual, ...reducidas].slice(0, MAX_FOTOS_PROPUESTA)),
              );
            }}
          />
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive sm:col-span-2">
          {error}
        </p>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <Button
          type="submit"
          size="lg"
          disabled={
            (!directa && fotos.length === 0 && !esManoObra) ||
            enviando ||
            (!esManoObra && procedencia === 'INVENTARIO' && !repuestoId)
          }
        >
          {enviando ? 'Guardando…' : directa ? 'Guardar en la orden' : 'Enviar al cliente'}
        </Button>
        <Button type="button" variant="outline" size="lg" onClick={() => setModo(null)}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
