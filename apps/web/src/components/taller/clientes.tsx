'use client';

import {
  type ClienteEnTaller,
  clienteEnTaller,
  type FichaClienteTaller,
  fichaClienteTaller,
} from '@tallerlab/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { EditarCliente } from './editar-cliente';
import { MotosDelCliente } from './motos-del-cliente';
import { QuitarCliente } from './quitar-cliente';
import { RegistrarCliente } from './registrar-cliente';
import { SolicitudesBorrado } from './solicitudes-borrado';
import { formatoPesos } from '@/lib/formato';
import { useSesion } from '@/lib/sesion';

const fecha = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('es-CO', { timeZone: 'America/Bogota' }) : 'Sin visitas';

export function PanelClientes() {
  const { api, estado } = useSesion();
  const rol = estado.tipo === 'activa' ? estado.sesion.usuario.rol : null;
  const puedeRegistrar = rol === 'ADMIN' || rol === 'RECEPCION';
  const [busqueda, setBusqueda] = useState('');
  const [archivados, setArchivados] = useState(false);
  const [clientes, setClientes] = useState<readonly ClienteEnTaller[]>([]);
  const [ficha, setFicha] = useState<FichaClienteTaller | null>(null);
  const [error, setError] = useState<string | null>(null);
  const ultimaBusqueda = useRef(0);

  const cargar = useCallback(
    (q: string, verArchivados = false) => {
      const id = ++ultimaBusqueda.current;
      return api(
        `/clientes?q=${encodeURIComponent(q)}${verArchivados ? '&archivados=1' : ''}`,
        z.array(clienteEnTaller),
      ).then(
        (lista) => {
          if (id !== ultimaBusqueda.current) return;
          setClientes(lista);
          setError(null);
        },
        () => {
          if (id === ultimaBusqueda.current) setError('No se pudo cargar la lista de clientes.');
        },
      );
    },
    [api],
  );

  useEffect(() => {
    void cargar('');
  }, [cargar]);

  async function abrir(id: string) {
    try {
      setFicha(await api(`/clientes/${id}`, fichaClienteTaller));
    } catch {
      setError('No se pudo abrir la ficha.');
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-heading text-3xl font-semibold">Clientes</h1>
      {rol === 'ADMIN' && (
        <SolicitudesBorrado
          alBorrar={() => {
            setFicha(null);
            void cargar(busqueda, archivados);
          }}
        />
      )}
      {puedeRegistrar && (
        <RegistrarCliente
          alRegistrar={(id) => {
            setArchivados(false);
            setBusqueda('');
            void cargar('');
            void abrir(id);
          }}
        />
      )}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void cargar(busqueda, archivados);
        }}
      >
        <input
          aria-label="Buscar por nombre, placa o celular"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Nombre, placa o celular"
          className="min-w-0 flex-1 rounded-md border bg-background px-3 py-2"
        />
        <Button type="submit">Buscar</Button>
      </form>
      {rol === 'ADMIN' && (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={archivados}
            onChange={(e) => {
              setArchivados(e.target.checked);
              setFicha(null);
              void cargar(busqueda, e.target.checked);
            }}
          />
          Ver los que quitaste de la lista
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="grid gap-6 lg:grid-cols-2">
        <ul className="flex flex-col divide-y rounded-md border">
          {clientes.length === 0 && <li className="p-3 text-sm">No hay clientes con ese dato.</li>}
          {clientes.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => void abrir(c.id)}
                className="flex w-full flex-col items-start gap-1 p-3 text-left hover:bg-muted"
              >
                <span className="font-medium">{c.nombre}</span>
                <span className="text-sm text-muted-foreground">
                  {c.placas.join(', ') || 'Sin vehículos'} · Última visita: {fecha(c.ultimaVisita)}{' '}
                  · {formatoPesos(c.totalGastado)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {ficha && (
          <Ficha
            ficha={ficha}
            editable={puedeRegistrar}
            esAdmin={rol === 'ADMIN'}
            alQuitar={(eliminado) => {
              if (eliminado) setFicha(null);
              else void abrir(ficha.id);
              void cargar(busqueda, archivados);
            }}
            alCambiar={() => {
              void abrir(ficha.id);
              void cargar(busqueda, archivados);
            }}
          />
        )}
      </div>
    </div>
  );
}

interface FichaProps {
  readonly ficha: FichaClienteTaller;
  readonly editable: boolean;
  readonly esAdmin: boolean;
  readonly alQuitar: (eliminado: boolean) => void;
  readonly alCambiar: () => void;
}

function Ficha({ ficha, editable, esAdmin, alQuitar, alCambiar }: FichaProps) {
  return (
    <section aria-label={`Ficha de ${ficha.nombre}`} className="flex flex-col gap-4">
      <h2 className="font-heading text-2xl font-semibold">{ficha.nombre}</h2>
      <dl className="grid grid-cols-2 gap-2 text-sm">
        {ficha.telefono && <Dato nombre="Celular" valor={ficha.telefono} />}
        {ficha.email && <Dato nombre="Correo" valor={ficha.email} />}
        {ficha.documento && <Dato nombre="Documento" valor={ficha.documento} />}
        <Dato nombre="Última visita" valor={fecha(ficha.ultimaVisita)} />
        <Dato nombre="Total gastado" valor={formatoPesos(ficha.totalGastado)} />
      </dl>
      {editable && <EditarCliente key={ficha.id} ficha={ficha} alGuardar={alCambiar} />}
      {editable ? (
        <MotosDelCliente
          clienteId={ficha.id}
          telefono={ficha.telefono}
          motos={ficha.motos}
          alCambiar={alCambiar}
        />
      ) : (
        <>
          <h3 className="font-heading text-lg font-semibold">Vehículos</h3>
          <ul className="text-sm">
            {ficha.motos.map((m) => (
              <li key={m.id}>
                {m.placa}: {m.marca} {m.modelo} {m.anio}, {m.kmActual.toLocaleString('es-CO')} km
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className="font-heading text-lg font-semibold">Historial</h3>
      <ul className="flex flex-col gap-2 text-sm">
        {ficha.ordenes.length === 0 && <li>Todavía no tiene órdenes.</li>}
        {ficha.ordenes.map((o) => (
          <li key={o.id} className="rounded-md border p-2">
            Orden {o.numero} · {o.placa} · {fecha(o.creadaEn)} · {o.estado} ·{' '}
            {formatoPesos(o.total)}
          </li>
        ))}
      </ul>
      {esAdmin && <QuitarCliente key={ficha.id} ficha={ficha} alCambiar={alQuitar} />}
    </section>
  );
}

function Dato({ nombre, valor }: { readonly nombre: string; readonly valor: string }) {
  return (
    <>
      <dt className="text-muted-foreground">{nombre}</dt>
      <dd>{valor}</dd>
    </>
  );
}
