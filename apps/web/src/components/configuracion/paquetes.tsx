'use client';

import { type PaqueteServicio, paqueteServicio } from '@tallerlab/contracts';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { formatoPesos, textoDuracion } from '@/lib/formato';
import { useSesion } from '@/lib/sesion';
import { Aviso, type Mensaje, textoError } from './campo';
import { type DatosFormularioPaquete, FormularioPaquete } from './formulario-paquete';

/** Las revisiones de marca van primero, por kilometraje; luego el resto por nombre. */
function ordenar(lista: readonly PaqueteServicio[]): PaqueteServicio[] {
  return [...lista].sort((a, b) => {
    if (a.kilometraje !== null && b.kilometraje !== null) return a.kilometraje - b.kilometraje;
    if (a.kilometraje !== null) return -1;
    if (b.kilometraje !== null) return 1;
    return a.nombre.localeCompare(b.nombre, 'es');
  });
}

function cuerpo(datos: DatosFormularioPaquete) {
  return {
    nombre: datos.nombre,
    precioManoObra: datos.precioManoObra,
    minutosEstimados: datos.minutosEstimados,
    kilometraje: datos.kilometraje,
    revisiones: datos.revisiones,
    ...(datos.descripcion ? { descripcion: datos.descripcion } : {}),
  };
}

export function Paquetes({ iniciales }: { readonly iniciales: readonly PaqueteServicio[] }) {
  const { api } = useSesion();
  const [paquetes, setPaquetes] = useState(() => ordenar(iniciales));
  const [editando, setEditando] = useState<string | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<Mensaje>(null);

  function reemplazar(p: PaqueteServicio) {
    setPaquetes((actual) => ordenar(actual.map((x) => (x.id === p.id ? p : x))));
  }

  async function crear(datos: DatosFormularioPaquete) {
    try {
      const nuevo = await api('/paquetes', paqueteServicio, {
        metodo: 'POST',
        cuerpo: cuerpo(datos),
      });
      setPaquetes((actual) => ordenar([...actual, nuevo]));
      setMensaje({ tipo: 'ok', texto: `Paquete "${nuevo.nombre}" creado` });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    }
  }

  async function editar(p: PaqueteServicio, datos: DatosFormularioPaquete) {
    try {
      const actualizado = await api(`/paquetes/${p.id}`, paqueteServicio, {
        metodo: 'PATCH',
        cuerpo: cuerpo(datos),
      });
      reemplazar(actualizado);
      setEditando(null);
      setMensaje({ tipo: 'ok', texto: `Paquete "${actualizado.nombre}" guardado` });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    }
  }

  async function alternar(p: PaqueteServicio) {
    try {
      reemplazar(
        await api(`/paquetes/${p.id}`, paqueteServicio, {
          metodo: 'PATCH',
          cuerpo: { activo: !p.activo },
        }),
      );
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    }
  }

  return (
    <section aria-labelledby="titulo-paquetes" className="flex max-w-3xl flex-col gap-4">
      <div>
        <h2 id="titulo-paquetes" className="font-heading text-2xl font-bold">
          Paquetes de servicio
        </h2>
        <p className="text-muted-foreground">
          Lo que el cliente escoge al reservar. Las revisiones de marca muestran el kilometraje y la
          lista de lo que se revisa en cada una.
        </p>
      </div>
      <ul className="divide-y divide-border">
        {paquetes.map((p) => (
          <li key={p.id} className={`py-3 ${p.activo ? '' : 'text-muted-foreground'}`}>
            {editando === p.id ? (
              <FormularioPaquete
                prefijo={`editar-${p.id}`}
                inicial={p}
                textoBoton="Guardar cambios"
                onGuardar={(datos) => editar(p, datos)}
                onCancelar={() => setEditando(null)}
              />
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">
                      {p.nombre}
                      {!p.activo && ' (oculto)'}
                    </p>
                    <p className="text-sm text-muted-foreground tabular-nums">
                      {p.kilometraje !== null && `${p.kilometraje.toLocaleString('es-CO')} km · `}
                      {formatoPesos(p.precioManoObra)} · {textoDuracion(p.minutosEstimados)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {p.revisiones.length > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-expanded={abierto === p.id}
                        onClick={() => setAbierto(abierto === p.id ? null : p.id)}
                      >
                        {abierto === p.id ? 'Ocultar lista' : `Ver lista (${p.revisiones.length})`}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEditando(p.id)}
                    >
                      Editar
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void alternar(p)}
                    >
                      {p.activo ? 'Ocultar' : 'Mostrar'}
                    </Button>
                  </div>
                </div>
                {abierto === p.id && (
                  <ol className="list-decimal space-y-1 pl-6 text-sm">
                    {p.revisiones.map((r) => (
                      <li key={r}>{r}</li>
                    ))}
                  </ol>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      <h3 className="font-heading text-lg font-semibold">Nuevo paquete</h3>
      <FormularioPaquete prefijo="nuevo" textoBoton="Crear paquete" onGuardar={crear} />
      <Aviso mensaje={mensaje} />
    </section>
  );
}
