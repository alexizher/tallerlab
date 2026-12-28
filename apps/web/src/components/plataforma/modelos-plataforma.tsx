'use client';

import {
  type AgregarModelo,
  describirMotor,
  type GuardarModelo,
  type ModeloCatalogo,
  type ModeloEscrito,
  type ModeloPendiente,
  type ModelosPanel,
  modelosPanel,
} from '@tallerlab/contracts';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ErrorApi, peticion } from '@/lib/api';
import { buscarModelos, usoDelModelo } from '@/lib/modelos-panel';
import { RUTA, textoError } from './comun';
import { FormularioModelo, NOMBRE_TIPO } from './formulario-modelo';

type Metodo = 'POST' | 'PUT' | 'DELETE';
type Cambiar = (metodo: Metodo, ruta: string, cuerpo?: unknown) => Promise<void>;

/** Modelos que escribieron los talleres, por aprobar, y los que ya se sugieren a todos. */
export function ModelosPlataforma({
  token,
  salir,
}: {
  readonly token: string;
  readonly salir: () => void;
}) {
  const [modelos, setModelos] = useState<ModelosPanel | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    peticion(`${RUTA}/modelos`, modelosPanel, { token }).then(
      (datos) => {
        if (vigente) setModelos(datos);
      },
      (fallo: unknown) => {
        if (!vigente) return;
        if (fallo instanceof ErrorApi && fallo.status === 401) salir();
        else setError(textoError(fallo));
      },
    );
    return () => {
      vigente = false;
    };
  }, [salir, token]);

  const cambiar: Cambiar = async (metodo, ruta, cuerpo) => {
    try {
      setModelos(await peticion(`${RUTA}/modelos${ruta}`, modelosPanel, { token, metodo, cuerpo }));
    } catch (fallo) {
      if (fallo instanceof ErrorApi && fallo.status === 401) salir();
      throw fallo;
    }
  };

  if (!modelos) return <p role={error ? 'alert' : 'status'}>{error ?? 'Cargando modelos…'}</p>;
  return (
    <div className="space-y-6">
      <Pendientes pendientes={modelos.pendientes} cambiar={cambiar} />
      <Catalogo catalogo={modelos.catalogo} cambiar={cambiar} />
    </div>
  );
}

function Pendientes({
  pendientes,
  cambiar,
}: {
  readonly pendientes: readonly ModeloPendiente[];
  readonly cambiar: Cambiar;
}) {
  return (
    <section
      aria-labelledby="titulo-pendientes"
      className="space-y-4 rounded-xl border bg-card p-4 sm:p-5"
    >
      <div>
        <h2 id="titulo-pendientes" className="font-heading text-xl font-semibold">
          Por aprobar ({pendientes.length})
        </h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          Modelos que los talleres escribieron porque no estaban en la lista. Al aprobar uno, se
          sugiere a todos los talleres. Los vehículos ya registrados no cambian.
        </p>
      </div>
      {pendientes.length === 0 ? (
        <p className="text-sm">No hay modelos por aprobar.</p>
      ) : (
        <ul className="divide-y">
          {pendientes.map((p) => (
            <li key={`${p.tipo}|${p.marca}|${p.modelo}`} className="space-y-2 py-4 first:pt-0">
              <Pendiente pendiente={p} cambiar={cambiar} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Pendiente({
  pendiente,
  cambiar,
}: {
  readonly pendiente: ModeloPendiente;
  readonly cambiar: Cambiar;
}) {
  const { tipo, marca, modelo } = pendiente;
  const origen: ModeloEscrito = { tipo, marca, modelo };
  const [error, setError] = useState<string | null>(null);

  function aprobar(datos: GuardarModelo): Promise<void> {
    const cuerpo: AgregarModelo = { ...datos, origen };
    return cambiar('POST', '', cuerpo);
  }

  async function descartar() {
    setError(null);
    try {
      await cambiar('POST', '/descartar', origen);
    } catch (fallo) {
      setError(textoError(fallo));
    }
  }

  return (
    <>
      <p className="text-sm text-muted-foreground">{usoDelModelo(pendiente)}</p>
      <FormularioModelo
        titulo={`${marca} ${modelo}`}
        inicial={pendiente}
        boton="Aprobar"
        guardar={aprobar}
      >
        <Button type="button" variant="outline" onClick={() => void descartar()}>
          Descartar
        </Button>
      </FormularioModelo>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </>
  );
}

function Catalogo({
  catalogo,
  cambiar,
}: {
  readonly catalogo: readonly ModeloCatalogo[];
  readonly cambiar: Cambiar;
}) {
  const [texto, setTexto] = useState('');
  const visibles = buscarModelos(catalogo, texto);
  return (
    <section
      aria-labelledby="titulo-modelos"
      className="space-y-4 rounded-xl border bg-card p-4 sm:p-5"
    >
      <h2 id="titulo-modelos" className="font-heading text-xl font-semibold">
        Modelos sugeridos ({catalogo.length})
      </h2>
      <FormularioModelo
        titulo="Agregar un modelo"
        boton="Agregar"
        guardar={(modelo) => cambiar('POST', '', modelo)}
      />
      <label className="block max-w-sm space-y-1 text-sm">
        <span>Buscar en la lista</span>
        <Input type="search" value={texto} onChange={(e) => setTexto(e.target.value)} />
      </label>
      {visibles.length === 0 ? (
        <p className="text-sm">Ningún modelo coincide con la búsqueda.</p>
      ) : (
        <ul className="divide-y">
          {visibles.map((m) => (
            <li key={m.id} className="py-3">
              <Modelo modelo={m} cambiar={cambiar} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Modelo({
  modelo,
  cambiar,
}: {
  readonly modelo: ModeloCatalogo;
  readonly cambiar: Cambiar;
}) {
  const [modo, setModo] = useState<'ver' | 'corregir' | 'quitar'>('ver');
  const [error, setError] = useState<string | null>(null);
  const nombre = `${modelo.marca} ${modelo.modelo}`;
  const cancelar = (
    <Button type="button" variant="outline" onClick={() => setModo('ver')}>
      Cancelar
    </Button>
  );

  async function corregir(datos: GuardarModelo) {
    await cambiar('PUT', `/${modelo.id}`, datos);
    setModo('ver');
  }

  async function quitar() {
    setError(null);
    try {
      await cambiar('DELETE', `/${modelo.id}`);
    } catch (fallo) {
      setError(textoError(fallo));
    }
  }

  if (modo === 'corregir') {
    return (
      <FormularioModelo
        titulo={`Corregir ${nombre}`}
        inicial={modelo}
        boton="Guardar"
        guardar={corregir}
      >
        {cancelar}
      </FormularioModelo>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm">
        {modo === 'quitar' ? `¿Quitar ${nombre} de las sugerencias?` : nombre}{' '}
        {modo === 'ver' && (
          <span className="text-muted-foreground">
            {NOMBRE_TIPO[modelo.tipo]}, {describirMotor(modelo)}
          </span>
        )}
      </p>
      <div className="flex gap-2">
        {modo === 'quitar' ? (
          <>
            <Button type="button" variant="destructive" onClick={() => void quitar()}>
              Quitar
            </Button>
            {cancelar}
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="outline"
              aria-label={`Corregir ${nombre}`}
              onClick={() => setModo('corregir')}
            >
              Corregir
            </Button>
            <Button
              type="button"
              variant="ghost"
              aria-label={`Quitar ${nombre}`}
              onClick={() => setModo('quitar')}
            >
              Quitar
            </Button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="w-full text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
