import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Suspense } from 'react';
import { FormularioCrearTaller } from '@/components/plataforma/formulario-crear-taller';
import { FormularioRegistro } from '@/components/cliente/formulario-registro';
import { tallerDelHost } from '@/lib/proxy-api';
import { leerCatalogoPublico } from '@/lib/catalogo-publico';
import { formatoPesos } from '@/lib/formato';
import { planDelRegistro, textosDireccion } from '@/lib/plan-registro';

export const metadata: Metadata = { title: 'Crear cuenta' };

type Consulta = Record<string, string | string[] | undefined>;

/**
 * En el subdominio de un taller, el cliente crea su cuenta; en el dominio raíz (sin taller),
 * quien tiene un taller lo registra y empieza su prueba.
 */
async function SegunDominio({ consulta }: { readonly consulta: Promise<Consulta> }) {
  const host = (await headers()).get('host');
  const sinTaller = tallerDelHost(host, process.env.DOMINIO_BASE) === null;
  if (sinTaller) {
    const elegido = planDelRegistro((await consulta).plan);
    const catalogo = await leerCatalogoPublico();
    const dePrueba = catalogo?.planes.find(({ plan }) => plan === catalogo.prueba.plan);
    if (!catalogo || !dePrueba)
      return (
        <section className="flex flex-col gap-6 py-6">
          <h1 className="font-heading text-4xl font-bold">Crea tu taller</h1>
          <p role="alert">No pudimos cargar los planes. Recarga la página en un momento.</p>
        </section>
      );
    const { dias } = catalogo.prueba;
    const planElegido = catalogo.planes.find(({ plan }) => plan === elegido);
    const direccion = textosDireccion(planElegido?.funciones ?? []);
    const precio = `${formatoPesos(dePrueba.precioMensualCop)} COP al mes, IVA incluido`;
    return (
      <section className="flex flex-col gap-6 py-6">
        <h1 className="font-heading text-4xl font-bold">Crea tu taller</h1>
        <p className="text-muted-foreground">
          {dias > 0
            ? `${dias} días gratis con el plan ${dePrueba.nombre}. No pedimos tarjeta.`
            : 'Sin periodo de prueba. El taller se activa al aprobar el pago de suscripción.'}
        </p>
        <div className="rounded-lg border bg-card p-4 text-sm">
          {dias > 0 ? (
            <>
              <p>
                Después de la prueba, el plan {dePrueba.nombre} cuesta <strong>{precio}</strong>. No
                se cobra ni se solicita tarjeta al crear la cuenta.
              </p>
              <p className="mt-2">
                Al activar la suscripción, el primer mes se cobra en ese momento. Si aún estás en
                prueba, la cobertura pagada empieza cuando termine; si la prueba vence sin un pago
                aprobado, el taller pasa a solo lectura.
              </p>
            </>
          ) : (
            <p>
              El plan {dePrueba.nombre} cuesta <strong>{precio}</strong>. Se solicita el pago al
              activar la cuenta; no se habilita hasta que PagoSim lo apruebe.
            </p>
          )}
          {planElegido && planElegido.plan !== dePrueba.plan && (
            <p className="mt-2">
              Elegiste el plan {planElegido.nombre}. Lo seleccionas al activar la suscripción desde
              tu taller.
            </p>
          )}
        </div>
        {direccion.dominioPropio && (
          <div className="rounded-lg border bg-card p-4 text-sm">
            <p className="font-medium">Tu propio dominio</p>
            <p className="mt-2">
              Todavía no se puede conectar. Tu taller empieza en su dirección de tallerlab.example y
              te avisamos cuando puedas usar tu dominio.
            </p>
          </div>
        )}
        <FormularioCrearTaller diasPrueba={dias} direccion={direccion} />
      </section>
    );
  }
  return (
    <section className="flex flex-col gap-6 py-6">
      <h1 className="font-heading text-4xl font-bold">Crea tu cuenta</h1>
      <FormularioRegistro />
    </section>
  );
}

export default function Registro({ searchParams }: { readonly searchParams: Promise<Consulta> }) {
  return (
    <Suspense>
      <SegunDominio consulta={searchParams} />
    </Suspense>
  );
}
