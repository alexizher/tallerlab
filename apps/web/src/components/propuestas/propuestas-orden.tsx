'use client';

import { ProcedenciaPieza } from '@/components/propuestas/procedencia-pieza';

import { type PropuestaRepuesto, propuestaRepuesto } from '@tallerlab/contracts';
import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { FotoProtegida } from '@/components/foto-protegida';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatoPesos } from '@/lib/formato';
import { useSesion } from '@/lib/sesion';
import { cn } from '@/lib/utils';
import { CambiarFotos } from './cambiar-fotos';
import { AnticipoCuenta } from './anticipo-cuenta';
import { AnticipoMostrador } from './anticipo-mostrador';
import { PiezaDelCliente } from './pieza-del-cliente';
import { textoAprobada, textoAprobar } from './textos-decision';

const ETIQUETA = {
  PENDIENTE: 'Esperando tu decisión',
  ESPERANDO_PAGO: 'Esperando pago',
  APROBADA: 'Aprobado',
  RECHAZADA: 'No aprobado',
} as const;

interface Props {
  readonly ordenId: string;
  readonly cerrada?: boolean;
  /** El cliente ve botones para decidir; el taller ve el estado. */
  readonly modo: 'cliente' | 'taller';
  /** Cambia cuando hay una propuesta nueva, para recargar la lista. */
  readonly version: number;
  /** Se llama después de una decisión, para recargar la orden. */
  readonly alDecidir?: () => void;
}

export function PropuestasOrden({ ordenId, modo, version, alDecidir, cerrada = false }: Props) {
  const { api, estado: sesion } = useSesion();
  const esMostrador =
    sesion.tipo === 'activa' &&
    (sesion.sesion.usuario.rol === 'ADMIN' || sesion.sesion.usuario.rol === 'RECEPCION');
  const esAdmin = sesion.tipo === 'activa' && sesion.sesion.usuario.rol === 'ADMIN';
  const [propuestas, setPropuestas] = useState<readonly PropuestaRepuesto[]>([]);
  const [recarga, setRecarga] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const puedeEditar =
    sesion.tipo === 'activa' && (esAdmin || sesion.sesion.usuario.rol === 'MECANICO');
  const [cambiandoFotos, setCambiandoFotos] = useState<string | null>(null);
  const [editando, setEditando] = useState<string | null>(null);
  const [retirando, setRetirando] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    let vigente = true;
    void api(`/ordenes/${ordenId}/propuestas`, z.array(propuestaRepuesto)).then(
      (nuevas) => {
        if (vigente) setPropuestas(nuevas);
      },
      () => {
        if (vigente) setError('No se pudieron cargar los repuestos adicionales.');
      },
    );
    return () => {
      vigente = false;
    };
  }, [api, ordenId, version, recarga]);

  async function decidir(id: string, aprobar: boolean) {
    try {
      const propuesta = propuestas.find((p) => p.id === id);
      await api(`/propuestas/${id}/decision`, z.null(), {
        metodo: 'POST',
        cuerpo: {
          aprobar,
          ...(propuesta ? { totalVisto: propuesta.cantidad * propuesta.precioUnitario } : {}),
        },
      });
      setError(null);
      setRecarga((r) => r + 1);
      alDecidir?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar tu decisión');
    }
  }

  async function guardarCorreccion(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const datos = new FormData(event.currentTarget);
    setGuardando(true);
    try {
      await api(`/propuestas/${id}`, z.null(), {
        metodo: 'PATCH',
        cuerpo: {
          descripcion: String(datos.get('descripcion') ?? ''),
          cantidad: Number(datos.get('cantidad')),
          precioUnitario: Number(datos.get('precioUnitario')),
          motivo: String(datos.get('motivo') ?? ''),
        },
      });
      setEditando(null);
      setError(null);
      setRecarga((r) => r + 1);
      alDecidir?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo corregir la propuesta');
    } finally {
      setGuardando(false);
    }
  }

  async function retirarPropuesta(id: string) {
    setGuardando(true);
    try {
      await api(`/propuestas/${id}`, z.null(), { metodo: 'DELETE' });
      setRetirando(null);
      setError(null);
      setRecarga((r) => r + 1);
      alDecidir?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo retirar la propuesta');
    } finally {
      setGuardando(false);
    }
  }

  if (propuestas.length === 0) return null;
  const pendientes = propuestas.filter((p) => p.estado === 'PENDIENTE');

  return (
    <section className="flex flex-col gap-3">
      <h2 className="font-heading text-xl font-semibold">
        {modo === 'cliente' && pendientes.length > 0
          ? 'El mecánico necesita tu aprobación'
          : 'Repuestos adicionales'}
      </h2>
      {modo === 'cliente' && pendientes.length > 0 && (
        <p className="text-muted-foreground">
          Son cosas que no venían en el servicio. Mira las fotos y decide cada una; solo se cobra lo
          que apruebes.
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {propuestas.map((p) => (
          <li
            key={p.id}
            className={cn(
              'flex flex-col gap-3 rounded-xl bg-card p-4',
              p.estado === 'RECHAZADA' && 'opacity-60',
            )}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="font-medium">
                {p.tipo === 'MANO_OBRA' && (
                  <span className="text-muted-foreground">Mano de obra: </span>
                )}
                {p.descripcion}
                {p.cantidad !== 1 && <span className="text-muted-foreground"> x {p.cantidad}</span>}
              </p>
              <p className="font-heading text-xl font-semibold tabular-nums">
                {formatoPesos(p.cantidad * p.precioUnitario)}
              </p>
            </div>
            <ProcedenciaPieza pieza={p} />
            {p.motivo && <p className="text-sm">{p.motivo}</p>}
            {p.requierePagoAnticipado && p.estado === 'PENDIENTE' && (
              <p className="rounded-md bg-muted p-3 text-sm font-medium">
                {modo === 'cliente'
                  ? 'Para pedir este repuesto debes pagarlo antes.'
                  : 'Pide pago anticipado: se aprueba cuando el cliente pague.'}
              </p>
            )}
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: p.fotos }, (_, i) => (
                <FotoProtegida
                  key={`${i}-${p.versionFotos}`}
                  ruta={`/ordenes/${ordenId}/propuestas/${p.id}/fotos/${i}?v=${encodeURIComponent(p.versionFotos ?? '')}`}
                  alt={`Foto ${i + 1} de ${p.descripcion}`}
                />
              ))}
            </div>
            {modo === 'taller' && !cerrada && puedeEditar && p.estado !== 'RECHAZADA' && (
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setRetirando(null);
                    setCambiandoFotos(null);
                    setEditando(editando === p.id ? null : p.id);
                  }}
                >
                  {editando === p.id ? 'Cerrar edición' : 'Editar propuesta'}
                </Button>
                {esAdmin && p.estado === 'PENDIENTE' && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditando(null);
                      setRetirando(retirando === p.id ? null : p.id);
                    }}
                  >
                    Retirar propuesta
                  </Button>
                )}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditando(null);
                    setCambiandoFotos(p.id);
                  }}
                >
                  Cambiar fotos
                </Button>
              </div>
            )}
            {modo === 'taller' && !cerrada && esAdmin && p.estado === 'APROBADA' && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setRetirando(retirando === p.id ? null : p.id)}
              >
                Quitar de la orden
              </Button>
            )}
            {cambiandoFotos === p.id && (
              <CambiarFotos
                propuestaId={p.id}
                alCancelar={() => setCambiandoFotos(null)}
                alGuardar={() => {
                  setCambiandoFotos(null);
                  setRecarga((r) => r + 1);
                  alDecidir?.();
                }}
              />
            )}
            {editando === p.id && (
              <form
                className="flex flex-col gap-3 rounded-lg border p-3"
                onSubmit={(event) => void guardarCorreccion(event, p.id)}
              >
                <label className="flex flex-col gap-1 text-sm font-medium">
                  Descripción
                  <Input
                    name="descripcion"
                    defaultValue={p.descripcion}
                    minLength={3}
                    maxLength={120}
                    required
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="flex flex-col gap-1 text-sm font-medium">
                    Cantidad
                    <Input
                      name="cantidad"
                      type="number"
                      min="0.01"
                      max="100"
                      step="0.01"
                      defaultValue={p.cantidad}
                      required
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-sm font-medium">
                    Precio por unidad
                    <Input
                      name="precioUnitario"
                      type="number"
                      min="0"
                      max="50000000"
                      step="1"
                      defaultValue={p.precioUnitario}
                      readOnly={p.procedencia === 'TRAIDO_POR_CLIENTE'}
                      required
                    />
                  </label>
                </div>
                <label className="flex flex-col gap-1 text-sm font-medium">
                  Motivo
                  <textarea
                    name="motivo"
                    defaultValue={p.motivo}
                    minLength={p.tipo === 'REPUESTO' ? 5 : undefined}
                    maxLength={500}
                    required={p.tipo === 'REPUESTO'}
                    className="min-h-20 rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  />
                </label>
                {p.estado === 'APROBADA' && (
                  <p className="text-sm">
                    Si sube el total o cambia la pieza, el cliente debe aprobarla de nuevo. Si baja,
                    el anticipo se descuenta del cobro final.
                  </p>
                )}
                {p.estado === 'ESPERANDO_PAGO' && (
                  <p className="text-sm">
                    Sin comprobante se recalcula el anticipo y se avisa al cliente. Con comprobante
                    no se permite editar.
                  </p>
                )}
                <Button type="submit" size="sm" disabled={guardando}>
                  {guardando ? 'Guardando…' : 'Guardar corrección'}
                </Button>
              </form>
            )}
            {retirando === p.id && (
              <div
                role="group"
                aria-label="Confirmar retiro"
                className="flex flex-wrap items-center gap-2 rounded-lg border p-3"
              >
                <p className="mr-auto text-sm">
                  {p.estado === 'APROBADA'
                    ? 'Se quitará esta línea y se recalculará el total.'
                    : 'Se retirará esta propuesta y sus fotos.'}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setRetirando(null)}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={guardando}
                  onClick={() => void retirarPropuesta(p.id)}
                >
                  {guardando ? 'Guardando…' : 'Confirmar retiro'}
                </Button>
              </div>
            )}
            {modo === 'taller' && !cerrada && p.estado !== 'RECHAZADA' && (
              <PiezaDelCliente
                pieza={p}
                puedeRecibir={esMostrador}
                alRecibir={() => {
                  setRecarga((r) => r + 1);
                  alDecidir?.();
                }}
              />
            )}
            {modo === 'taller' && esMostrador && p.estado === 'ESPERANDO_PAGO' ? (
              <AnticipoMostrador
                propuestaId={p.id}
                tieneComprobante={p.tieneComprobante}
                alCambiar={() => {
                  setRecarga((r) => r + 1);
                  alDecidir?.();
                }}
              />
            ) : modo === 'cliente' && p.estado === 'ESPERANDO_PAGO' ? (
              <AnticipoCuenta
                propuestaId={p.id}
                valor={p.cantidad * p.precioUnitario}
                tieneComprobante={p.tieneComprobante}
                alSubir={() => {
                  setRecarga((r) => r + 1);
                  alDecidir?.();
                }}
              />
            ) : modo === 'cliente' && p.estado === 'PENDIENTE' ? (
              <div className="flex flex-wrap gap-2">
                <Button size="lg" onClick={() => void decidir(p.id, true)}>
                  {textoAprobar(p)}
                </Button>
                <Button size="lg" variant="outline" onClick={() => void decidir(p.id, false)}>
                  No aprobar
                </Button>
              </div>
            ) : (
              <p
                className={cn(
                  'text-sm font-medium',
                  p.estado === 'APROBADA' && 'text-estado-listo',
                  p.estado === 'PENDIENTE' && 'text-estado-espera',
                )}
              >
                {modo === 'taller' && p.estado === 'PENDIENTE'
                  ? 'Esperando al cliente'
                  : modo === 'cliente' && p.estado === 'APROBADA'
                    ? textoAprobada(p, cerrada)
                    : ETIQUETA[p.estado]}
                {modo === 'taller' && p.porEnlace && ' por el enlace del vehículo'}
              </p>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </section>
  );
}
