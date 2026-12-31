'use client';

import { type ConfiguracionTaller, configuracionTaller } from '@tallerlab/contracts';
import Image from 'next/image';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';
import { INGRESO_TALLER } from '@/lib/taller';
import { Aviso, Campo, type Mensaje, textoError } from './campo';

interface Props {
  readonly configuracion: ConfiguracionTaller;
  readonly alCambiar: (c: ConfiguracionTaller) => void;
}

export function MarcaTaller({ configuracion, alCambiar }: Props) {
  const { api } = useSesion();
  const [primario, setPrimario] = useState(configuracion.colorPrimario ?? '#24599a');
  const [secundario, setSecundario] = useState(configuracion.colorSecundario ?? '#e8edf3');
  const [titulo, setTitulo] = useState(configuracion.ingresoTitulo ?? '');
  const [texto, setTexto] = useState(configuracion.ingresoTexto ?? '');
  const [version, setVersion] = useState(0);
  const [mensaje, setMensaje] = useState<Mensaje>(null);

  async function guardar() {
    try {
      const nueva = await api('/configuracion', configuracionTaller, {
        metodo: 'PATCH',
        cuerpo: { colorPrimario: primario, colorSecundario: secundario },
      });
      alCambiar(nueva);
      setMensaje({ tipo: 'ok', texto: 'Colores guardados. Se aplican al recargar el taller.' });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    }
  }

  async function guardarTextos() {
    try {
      const nueva = await api('/configuracion', configuracionTaller, {
        metodo: 'PATCH',
        cuerpo: { ingresoTitulo: titulo.trim() || null, ingresoTexto: texto.trim() || null },
      });
      alCambiar(nueva);
      setMensaje({ tipo: 'ok', texto: 'Textos guardados. Se ven en la pantalla de ingreso.' });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    }
  }

  async function subirLogo(archivo: File) {
    const datos = new FormData();
    datos.append('logo', archivo);
    try {
      alCambiar(
        await api('/configuracion/logo', configuracionTaller, { metodo: 'PUT', cuerpo: datos }),
      );
      setVersion((v) => v + 1);
      setMensaje({ tipo: 'ok', texto: 'Logo actualizado.' });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    }
  }

  async function quitarLogo() {
    try {
      alCambiar(await api('/configuracion/logo', configuracionTaller, { metodo: 'DELETE' }));
      setVersion((v) => v + 1);
      setMensaje({ tipo: 'ok', texto: 'Logo eliminado.' });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    }
  }

  return (
    <section aria-labelledby="titulo-marca" className="flex max-w-xl flex-col gap-6">
      <div>
        <h2 id="titulo-marca" className="font-heading text-2xl font-bold">
          Logo y colores
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Tu identidad aparecerá en la página pública y en el panel del taller.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <label htmlFor="logo-taller" className="text-sm font-medium">
          Logo del taller
        </label>
        {configuracion.logoUrl && (
          <Image
            src={`${configuracion.logoUrl}?v=${version}`}
            alt={`Logo de ${configuracion.nombre}`}
            width={96}
            height={96}
            unoptimized
            className="mb-2 h-24 w-24 rounded-lg border border-border bg-white object-contain p-2"
          />
        )}
        <input
          id="logo-taller"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:font-medium"
          onChange={(e) => {
            const archivo = e.target.files?.[0];
            if (archivo) void subirLogo(archivo);
            e.target.value = '';
          }}
        />
        <p className="text-sm text-muted-foreground">PNG, JPG o WebP. Máximo 5 MB.</p>
        {configuracion.logoUrl && (
          <Button type="button" variant="outline" onClick={() => void quitarLogo()}>
            Quitar logo
          </Button>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-2 text-sm font-medium">
          Color principal
          <input
            type="color"
            value={primario}
            onChange={(e) => setPrimario(e.target.value)}
            className="h-12 w-full cursor-pointer rounded border border-border"
          />
        </label>
        <label className="flex flex-col gap-2 text-sm font-medium">
          Color secundario
          <input
            type="color"
            value={secundario}
            onChange={(e) => setSecundario(e.target.value)}
            className="h-12 w-full cursor-pointer rounded border border-border"
          />
        </label>
      </div>
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          setPrimario('#1e4f8f');
          setSecundario('#dfe3e6');
          void api('/configuracion', configuracionTaller, {
            metodo: 'PATCH',
            cuerpo: { colorPrimario: null, colorSecundario: null },
          })
            .then(alCambiar)
            .then(
              () => setMensaje({ tipo: 'ok', texto: 'Colores predeterminados restaurados.' }),
              (e: unknown) => setMensaje({ tipo: 'error', texto: textoError(e) }),
            );
        }}
      >
        Restaurar colores predeterminados
      </Button>
      <div className="flex items-center gap-3 rounded-lg border border-border p-4">
        <span
          className="rounded-md px-4 py-2 font-medium"
          style={{ backgroundColor: primario, color: '#fff' }}
        >
          Botón principal
        </span>
        <span
          className="rounded-md px-4 py-2"
          style={{ backgroundColor: secundario, color: '#17212b' }}
        >
          Color secundario
        </span>
      </div>
      <Button type="button" onClick={() => void guardar()}>
        Guardar colores
      </Button>
      <div className="flex flex-col gap-4 border-t border-border pt-6">
        <h3 className="font-heading text-xl font-semibold">Pantalla de ingreso del personal</h3>
        <Campo
          etiqueta="Título"
          name="ingreso-titulo"
          value={titulo}
          minLength={3}
          maxLength={50}
          placeholder={INGRESO_TALLER.titulo}
          onChange={(e) => setTitulo(e.target.value)}
        />
        <Campo
          etiqueta="Descripción"
          name="ingreso-texto"
          value={texto}
          minLength={3}
          maxLength={140}
          placeholder={INGRESO_TALLER.texto}
          ayuda="Si dejas un campo vacío, se usa el texto de ejemplo."
          onChange={(e) => setTexto(e.target.value)}
        />
        <Button type="button" onClick={() => void guardarTextos()}>
          Guardar textos
        </Button>
      </div>
      <Aviso mensaje={mensaje} />
    </section>
  );
}
