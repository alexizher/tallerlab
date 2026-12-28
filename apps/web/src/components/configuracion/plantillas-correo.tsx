'use client';

import {
  clavePlantillaCorreo,
  plantillaCorreo,
  textoPlantillaCorreo,
  vistaPreviaCorreo,
  type ClavePlantillaCorreo,
  type PlantillaCorreo,
  type TextoPlantillaCorreo,
} from '@tallerlab/contracts';
import { useEffect, useState, type FormEvent } from 'react';
import { z } from 'zod';
import { useSesion } from '@/lib/sesion';
import { Button } from '@/components/ui/button';
import { Campo } from './campo';

type VistaPrevia = z.infer<typeof vistaPreviaCorreo>;
const RUTA = '/configuracion/plantillas-correo';

export function EditorPlantillasCorreo() {
  const { api } = useSesion();
  const [plantillas, setPlantillas] = useState<PlantillaCorreo[]>([]);
  const [clave, setClave] = useState<ClavePlantillaCorreo>('soat');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    void api(RUTA, z.array(plantillaCorreo)).then(
      (lista) => {
        if (vigente) setPlantillas(lista);
      },
      () => {
        if (vigente) setError('No se pudieron cargar las plantillas de correo.');
      },
    );
    return () => {
      vigente = false;
    };
  }, [api]);

  const actual = plantillas.find((p) => p.clave === clave);
  if (error) return <p role="alert">{error}</p>;
  if (!actual) return <p className="text-muted-foreground">Cargando plantillas…</p>;

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <h1 className="font-heading text-3xl font-semibold">Plantillas de correo</h1>
        <label className="grid max-w-md gap-1 text-sm font-medium">
          Correo al cliente
          <select
            value={clave}
            onChange={(e) => setClave(clavePlantillaCorreo.parse(e.target.value))}
            className="rounded-lg border border-input bg-card px-3 py-2 text-base"
          >
            {plantillas.map((p) => (
              <option key={p.clave} value={p.clave}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>
      <EditarPlantilla
        key={clave}
        plantilla={actual}
        alCambiar={(personalizada) =>
          setPlantillas((lista) =>
            lista.map((p) => (p.clave === clave ? { ...p, personalizada } : p)),
          )
        }
      />
    </div>
  );
}

function EditarPlantilla({
  plantilla,
  alCambiar,
}: {
  plantilla: PlantillaCorreo;
  alCambiar: (contenido: TextoPlantillaCorreo | null) => void;
}) {
  const { api } = useSesion();
  const [texto, setTexto] = useState(plantilla.personalizada ?? plantilla.predeterminada);
  const [vista, setVista] = useState<VistaPrevia | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const ruta = `${RUTA}/${plantilla.clave}`;

  function editar(cambio: Partial<TextoPlantillaCorreo>) {
    setTexto((actual) => ({ ...actual, ...cambio }));
    setVista(null);
    setAviso(null);
    setError(null);
  }

  async function aplicar(accion: 'guardar' | 'previsualizar' | 'restaurar') {
    setOcupado(true);
    setError(null);
    setAviso(null);
    try {
      if (accion === 'restaurar') {
        await api(ruta, z.null(), { metodo: 'DELETE' });
        alCambiar(null);
        setTexto(plantilla.predeterminada);
        setVista(null);
        setAviso('Restauraste el texto predeterminado.');
        return;
      }
      const contenido = textoPlantillaCorreo.safeParse(texto);
      if (!contenido.success) {
        setError('Escribe un asunto de una sola línea y un mensaje antes de continuar.');
        return;
      }
      if (accion === 'previsualizar') {
        setVista(
          await api(`${ruta}/vista-previa`, vistaPreviaCorreo, {
            metodo: 'POST',
            cuerpo: contenido.data,
          }),
        );
      } else {
        await api(ruta, z.null(), { metodo: 'PUT', cuerpo: contenido.data });
        alCambiar(contenido.data);
        setTexto(contenido.data);
        setAviso('Plantilla guardada.');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar la acción.');
    } finally {
      setOcupado(false);
    }
  }

  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void aplicar('guardar');
  }

  return (
    <div className="grid items-start gap-5 xl:grid-cols-2">
      <form onSubmit={guardar} className="grid gap-4 rounded-xl border bg-card p-5">
        <fieldset disabled={ocupado} className="grid min-w-0 gap-4">
          <Campo
            etiqueta="Asunto"
            name="asunto"
            value={texto.asunto}
            maxLength={180}
            required
            onChange={(e) => editar({ asunto: e.target.value })}
          />
          <label className="grid gap-1 text-sm font-medium">
            Mensaje
            <textarea
              name="cuerpo"
              value={texto.cuerpo}
              onChange={(e) => editar({ cuerpo: e.target.value })}
              required
              maxLength={5000}
              rows={8}
              className="rounded-lg border border-input bg-background px-3 py-2 text-base"
            />
          </label>
          <div className="grid gap-1.5">
            <p className="text-sm font-medium">Variables disponibles</p>
            <ul className="flex flex-wrap gap-1.5">
              {plantilla.variables.map((v) => (
                <li key={v}>
                  <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{`{{${v}}}`}</code>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">Guardar</Button>
            <Button type="button" variant="outline" onClick={() => void aplicar('previsualizar')}>
              Ver vista previa
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={!plantilla.personalizada}
              onClick={() => void aplicar('restaurar')}
            >
              Restaurar texto predeterminado
            </Button>
          </div>
        </fieldset>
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
      </form>
      {vista && (
        <section
          className="grid min-w-0 gap-3 rounded-xl border bg-card p-4"
          aria-labelledby="vista-correo"
        >
          <h2 id="vista-correo" className="font-heading text-xl font-semibold">
            Vista previa del correo
          </h2>
          <p className="break-words text-sm">
            <strong>Asunto</strong> · {vista.asunto}
          </p>
          <iframe
            sandbox=""
            srcDoc={vista.html}
            title="Correo con la marca del taller"
            className="h-[420px] w-full rounded-md border"
          />
          <details>
            <summary className="cursor-pointer text-sm font-medium">Versión en texto plano</summary>
            <p className="mt-2 whitespace-pre-wrap break-words text-sm">{vista.texto}</p>
          </details>
        </section>
      )}
    </div>
  );
}
