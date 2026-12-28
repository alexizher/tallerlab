import { ArrowRight, Check, Minus } from 'lucide-react';
import Link from 'next/link';
import type { CatalogoPublico } from '@tallerlab/contracts';
import { buttonVariants } from '@/components/ui/button';
import { formatoPesos } from '@/lib/formato';
import { planesLanding } from '@/lib/planes-landing';
import { CORREO_TALLERLAB } from '@/lib/sitio-publico';
import { cn } from '@/lib/utils';

/** Con `catalogo` en null la API no respondió: se dice en vez de mostrar precios viejos. */
export function Planes({ catalogo }: { readonly catalogo: CatalogoPublico | null }) {
  const planes = planesLanding(catalogo?.planes ?? []);
  const dias = catalogo?.prueba.dias ?? 0;
  const planPrueba = planes.find(({ plan }) => plan === catalogo?.prueba.plan);
  return (
    <section
      id="planes"
      aria-labelledby="titulo-planes"
      className="scroll-mt-20 border-y bg-background"
    >
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24">
        <h2
          id="titulo-planes"
          className="font-heading text-4xl leading-none font-medium sm:text-5xl"
        >
          Planes y precios
        </h2>
        {catalogo ? (
          <p className="mt-4 max-w-2xl text-lg text-pretty text-muted-foreground">
            Precios mensuales en pesos colombianos, IVA incluido.{' '}
            {dias > 0
              ? `Empiezas con ${dias} días del plan ${planPrueba?.nombre ?? ''} y eliges con cuál seguir.`
              : 'El taller se activa cuando se aprueba el pago.'}
          </p>
        ) : (
          <p role="status" className="mt-6 rounded-lg border bg-card p-4">
            No pudimos cargar los precios. Recarga la página en un momento o escríbenos a{' '}
            {CORREO_TALLERLAB}.
          </p>
        )}
        <div className="mt-10 grid gap-5 lg:grid-cols-3">
          {planes.map(({ plan, nombre, precio, href, detalles }) => {
            const destacado = plan === planPrueba?.plan;
            return (
              <article
                key={plan}
                aria-labelledby={`nombre-${plan}`}
                className={cn(
                  'flex flex-col rounded-2xl border bg-card p-6 sm:p-7',
                  destacado && 'border-primary ring-1 ring-primary',
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 id={`nombre-${plan}`} className="font-heading text-3xl font-semibold">
                    {nombre}
                  </h3>
                  {destacado && dias > 0 && (
                    <span className="rounded-md bg-acento px-2.5 py-1 text-sm font-medium text-acento-foreground">
                      El de la prueba gratis
                    </span>
                  )}
                </div>
                <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
                  <span className="font-heading text-5xl font-medium tabular-nums">
                    {formatoPesos(precio)}
                  </span>
                  <span className="text-muted-foreground">COP / mes</span>
                </p>
                <ul className="mt-5 mb-7 flex flex-col gap-2.5 border-t pt-5">
                  {detalles.map(({ texto, incluido }) => {
                    const Icono = incluido ? Check : Minus;
                    return (
                      <li
                        key={texto}
                        className={cn(
                          'flex items-start gap-2',
                          !incluido && 'text-muted-foreground',
                        )}
                      >
                        <Icono
                          aria-hidden
                          className={cn('mt-1 size-4 shrink-0', incluido && 'text-primary')}
                        />
                        {texto}
                      </li>
                    );
                  })}
                </ul>
                <Link
                  href={href}
                  prefetch={false}
                  className={cn(
                    buttonVariants({
                      size: 'lg',
                      variant: destacado ? 'default' : 'outline',
                      className: 'mt-auto min-h-12 text-base',
                    }),
                  )}
                >
                  Elegir plan {nombre} <ArrowRight aria-hidden />
                </Link>
              </article>
            );
          })}
        </div>
        <p className="mt-8 max-w-4xl text-pretty text-muted-foreground">
          <strong className="font-medium text-foreground">Todos los planes incluyen</strong>{' '}
          órdenes, recepción, enlace al cliente, propuestas, pagos anticipados y Bre-B, avisos por
          correo y push, y tu logo y colores.
        </p>
      </div>
    </section>
  );
}
