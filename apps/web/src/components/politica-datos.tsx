'use client';

import { type VitrinaTaller, vitrinaTaller } from '@tallerlab/contracts';
import { type ReactNode, useEffect, useState } from 'react';
import { peticion } from '@/lib/api';

/** La API puede tardar en arrancar. */
const LIMITE_MS = 60_000;

/**
 * Política de tratamiento de datos (Ley 1581 de 2012 y Decreto 1377 de 2013). Los datos
 * del responsable salen de Configuración: así cada taller la tiene completa sin editar código.
 */
export function PoliticaDatos() {
  const [taller, setTaller] = useState<VitrinaTaller | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    peticion('/configuracion/vitrina', vitrinaTaller, { limiteMs: LIMITE_MS }).then(setTaller, () =>
      setError(true),
    );
  }, []);

  if (error)
    return <p role="alert">No pudimos cargar la política. Intenta de nuevo en un momento.</p>;
  if (!taller) return <p className="text-muted-foreground">Cargando…</p>;

  const faltan = [
    !taller.razonSocial && 'razón social',
    !taller.nit && 'NIT',
    !taller.direccion && 'dirección',
    !taller.correoContacto && 'correo para datos personales',
  ].filter(Boolean);
  const responsable = taller.razonSocial ?? taller.nombre;
  const contacto = taller.correoContacto ?? 'el correo del taller';

  return (
    <div className="flex flex-col gap-8 leading-relaxed">
      {faltan.length > 0 && (
        <p role="status" className="rounded-lg bg-muted p-4 text-muted-foreground">
          El taller todavía no completa en Configuración: {faltan.join(', ')}.
        </p>
      )}

      <Seccion titulo="Quién es el responsable">
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1">
          <Dato nombre="Responsable" valor={responsable} />
          <Dato nombre="NIT" valor={taller.nit} />
          <Dato nombre="Dirección" valor={taller.direccion} />
          <Dato nombre="Correo" valor={taller.correoContacto} />
          <Dato nombre="Teléfono" valor={taller.whatsapp} />
        </dl>
      </Seccion>

      <Seccion titulo="Qué datos tratamos">
        <p>
          Tu nombre, correo, celular y documento de identidad; los datos de tus vehículos (placa,
          marca, modelo y kilometraje); las órdenes de servicio con sus fotos, repuestos, firmas y
          pagos; y tus reservas. El celular y el documento se guardan cifrados.
        </p>
        <p>
          También anotamos qué páginas y acciones usa cada cuenta, sin su contenido, para encontrar
          y corregir fallas.
        </p>
      </Seccion>

      <Seccion titulo="Para qué los usamos">
        <ul className="list-disc pl-5">
          <li>Agendar tus reservas y recibir tu vehículo en el taller.</li>
          <li>Avisarte del avance del servicio y pedirte aprobación de repuestos.</li>
          <li>Cobrar los servicios y entregar los soportes de pago.</li>
          <li>Registrar la garantía de los repuestos y recordarte los próximos mantenimientos.</li>
          <li>Cumplir obligaciones contables y legales.</li>
        </ul>
        <p>No vendemos tus datos ni los usamos para publicidad de terceros.</p>
      </Seccion>

      <Seccion titulo="Con quién los compartimos">
        <p>
          Con los proveedores que operan el servicio, que pueden tener servidores fuera de Colombia:
          alojamiento de la aplicación y archivos, envío de correos, WhatsApp (Meta), Telegram si
          activas sus avisos y las notificaciones del celular (Google o Apple). Solo reciben lo
          necesario para prestar ese servicio. También con autoridades, cuando la ley lo exija.
        </p>
        <p>
          Si buscas talleres cercanos en el bot de Telegram, usamos la ubicación que compartes para
          esa búsqueda y no la guardamos.
        </p>
      </Seccion>

      <Seccion titulo="Tus derechos">
        <p>
          Puedes conocer, actualizar y corregir tus datos; pedir prueba de la autorización que nos
          diste; saber cómo los usamos; revocar la autorización o pedir que los borremos cuando no
          exista un deber legal de conservarlos; y presentar quejas ante la Superintendencia de
          Industria y Comercio.
        </p>
      </Seccion>

      <Seccion titulo="Cómo ejercerlos">
        <p>
          Desde tu perfil en la aplicación puedes ver y corregir tus datos, descargarlos y pedir el
          borrado. También puedes escribir a {contacto}. Las consultas se responden en máximo 10
          días hábiles y los reclamos en máximo 15 días hábiles.
        </p>
      </Seccion>

      <Seccion titulo="Cuánto tiempo los guardamos">
        <p>
          Mientras seas cliente. Si pides el borrado, quitamos tu nombre, contacto y documento, y
          borramos los avisos que te enviamos. Las órdenes y pagos se conservan sin tus datos
          personales, como soporte contable y de garantía, durante el tiempo que exige la ley.
        </p>
      </Seccion>

      <Seccion titulo="Menores de edad">
        <p>
          La aplicación no está dirigida a menores. Si un menor es dueño de un vehículo, sus datos
          los entrega y autoriza su representante legal.
        </p>
      </Seccion>
    </div>
  );
}

function Seccion({ titulo, children }: { readonly titulo: string; readonly children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-heading text-2xl font-semibold">{titulo}</h2>
      {children}
    </section>
  );
}

function Dato({ nombre, valor }: { readonly nombre: string; readonly valor: string | null }) {
  return (
    <>
      <dt className="text-muted-foreground">{nombre}</dt>
      <dd>{valor ?? <span className="text-muted-foreground">Pendiente</span>}</dd>
    </>
  );
}
