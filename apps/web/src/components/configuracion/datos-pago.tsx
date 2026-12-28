'use client';

import { type ConfiguracionTaller, configuracionTaller } from '@tallerlab/contracts';
import { useState } from 'react';
import { PagoBreb } from '@/components/pago-breb';
import { Button } from '@/components/ui/button';
import { useSesion } from '@/lib/sesion';
import { useQrTaller } from '@/lib/use-qr-taller';
import { Aviso, Campo, type Mensaje, textoError } from './campo';

const TOTAL_DE_EJEMPLO = 185_000;

interface Props {
  readonly configuracion: ConfiguracionTaller;
  readonly alCambiar: (c: ConfiguracionTaller) => void;
}

export function DatosPago({ configuracion, alCambiar }: Props) {
  const { api } = useSesion();
  const [mensaje, setMensaje] = useState<Mensaje>(null);
  const [versionQr, setVersionQr] = useState(0);
  const qrUrl = useQrTaller(configuracion.tieneQr, versionQr);

  async function guardar(formulario: FormData) {
    const texto = (campo: string) => String(formulario.get(campo) ?? '').trim() || undefined;
    try {
      const nueva = await api('/configuracion', configuracionTaller, {
        metodo: 'PATCH',
        cuerpo: {
          nombre: texto('nombre'),
          nit: texto('nit'),
          razonSocial: texto('razonSocial'),
          correoContacto: texto('correoContacto'),
          direccion: texto('direccion'),
          whatsapp: texto('whatsapp'),
          banco: texto('banco'),
          llaveBreb: texto('llaveBreb'),
          resenaUrl: texto('resenaUrl') ?? null,
        },
      });
      alCambiar(nueva);
      setMensaje({ tipo: 'ok', texto: 'Datos guardados' });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    }
  }

  async function subirQr(archivo: File) {
    const datos = new FormData();
    datos.append('qr', archivo);
    try {
      alCambiar(
        await api('/configuracion/qr', configuracionTaller, { metodo: 'PUT', cuerpo: datos }),
      );
      setVersionQr((v) => v + 1);
      setMensaje({ tipo: 'ok', texto: 'QR actualizado' });
    } catch (e) {
      setMensaje({ tipo: 'error', texto: textoError(e) });
    }
  }

  return (
    <section aria-labelledby="titulo-pago" className="grid gap-8 lg:grid-cols-[1fr_auto]">
      <div className="flex max-w-lg flex-col gap-4">
        <h2 id="titulo-pago" className="font-heading text-2xl font-bold">
          Taller y pago
        </h2>
        <form action={guardar} className="flex flex-col gap-4">
          <Campo
            etiqueta="Nombre del taller"
            name="nombre"
            defaultValue={configuracion.nombre}
            required
          />
          <Campo
            etiqueta="NIT"
            name="nit"
            defaultValue={configuracion.nit ?? ''}
            placeholder="901234567-8"
          />
          <Campo
            etiqueta="Razón social"
            name="razonSocial"
            defaultValue={configuracion.razonSocial ?? ''}
            placeholder="Taller Ejemplo SAS o el nombre del dueño"
            ayuda="Responsable de los datos de los clientes. Sale en la política de privacidad."
          />
          <Campo
            etiqueta="Correo para datos personales"
            name="correoContacto"
            type="email"
            defaultValue={configuracion.correoContacto ?? ''}
            placeholder="datos@taller.example"
            ayuda="Aquí los clientes piden ver, corregir o borrar sus datos."
          />
          <Campo
            etiqueta="Dirección"
            name="direccion"
            defaultValue={configuracion.direccion ?? ''}
            placeholder="Cra 50 # 30-20, Medellín"
            ayuda="Sale en la página de inicio, con el enlace al mapa."
          />
          <Campo
            etiqueta="WhatsApp del taller"
            name="whatsapp"
            defaultValue={configuracion.whatsapp ?? ''}
            placeholder="3001234567"
            ayuda="El botón Escribir por WhatsApp de la página de inicio abre este número."
          />
          <Campo
            etiqueta="Enlace para reseñas en Google"
            name="resenaUrl"
            type="url"
            defaultValue={configuracion.resenaUrl ?? ''}
            placeholder="https://g.page/r/…/review"
            ayuda="Se ofrece a cada cliente después de calificar el servicio. Vacío, no se muestra."
          />
          <Campo
            etiqueta="Banco"
            name="banco"
            defaultValue={configuracion.banco ?? ''}
            placeholder="Banco de ejemplo"
          />
          <Campo
            etiqueta="Llave Bre-B"
            name="llaveBreb"
            defaultValue={configuracion.llaveBreb ?? ''}
            ayuda="Celular, documento, correo o la llave que empieza con @ que te dio el banco."
          />
          <Button type="submit" className="self-start">
            Guardar datos
          </Button>
        </form>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="qr" className="text-sm font-medium">
            QR que entregó el banco
          </label>
          <input
            id="qr"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-secondary file:px-3 file:py-2 file:font-medium"
            onChange={(e) => {
              const archivo = e.target.files?.[0];
              if (archivo) void subirQr(archivo);
              e.target.value = '';
            }}
          />
          <p className="text-sm text-muted-foreground">Una foto o captura del QR. Máximo 5 MB.</p>
        </div>
        <Aviso mensaje={mensaje} />
      </div>
      <div className="flex flex-col gap-2">
        <h3 className="font-heading text-lg font-semibold">Así lo verá el cliente</h3>
        <PagoBreb
          total={TOTAL_DE_EJEMPLO}
          llave={configuracion.llaveBreb}
          banco={configuracion.banco}
          qrUrl={qrUrl}
        />
      </div>
    </section>
  );
}
