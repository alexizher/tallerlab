import { ArrowRight, ChevronDown } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import type { CatalogoPublico } from '@tallerlab/contracts';
import { buttonVariants } from '@/components/ui/button';
import { datosEstructurados, llamadoAProbar, preguntasLanding } from '@/lib/contenido-landing';
import { formatoPesos } from '@/lib/formato';
import { CORREO_TALLERLAB } from '@/lib/sitio-publico';
import { cn } from '@/lib/utils';
import { DEMO_PORTADA } from '@/lib/demos-landing';
import { Demos } from './demos';
import { Funciones } from './funciones';
import { MuestraTablero } from './muestra-tablero';
import { Planes } from './planes';
import { VideoDemo } from './video-demo';

const cambios = [
  {
    antes: 'Las fotos de recepción se quedan en el celular de quien recibió.',
    ahora: 'Quedan en la orden, con el kilometraje, los daños y la firma del cliente.',
  },
  {
    antes: 'Llamas varias veces para que te aprueben un repuesto.',
    ahora: 'El cliente ve la foto y el precio en su enlace, y decide ahí mismo.',
  },
  {
    antes: 'Al entregar, te discuten un cobro.',
    ahora: 'La orden guarda cada repuesto propuesto y lo que respondió el cliente.',
  },
  {
    antes: 'El comprobante del pago se pierde entre mensajes.',
    ahora: 'El cliente lo sube desde su enlace y lo encuentras en la orden.',
  },
];

const enlaceNav = 'inline-flex min-h-11 items-center hover:text-primary';
const tituloSeccion = 'font-heading text-4xl leading-none font-medium text-balance sm:text-5xl';

interface Props {
  readonly catalogo: CatalogoPublico | null;
}

/** Con `catalogo` en null la API no respondió: la página se muestra sin precios. */
export function Landing({ catalogo }: Props) {
  const probar = llamadoAProbar(catalogo);
  return (
    <div className="bg-card">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: datosEstructurados(catalogo) }}
      />
      <Encabezado probar={probar} />
      <main>
        <Portada catalogo={catalogo} probar={probar} />
        <Cambios />
        <Demos />
        <Tablero />
        <Funciones planes={catalogo?.planes ?? []} />
        <Planes catalogo={catalogo} />
        <Preguntas catalogo={catalogo} />
        <Cierre probar={probar} />
      </main>
      <Pie />
    </div>
  );
}

type Llamado = ReturnType<typeof llamadoAProbar>;

function Encabezado({ probar }: { readonly probar: Llamado }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-card">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/" className="flex min-h-11 items-center gap-2 font-heading text-2xl font-bold">
          <Image src="/icon-192.png" width={36} height={36} alt="" />
          TallerLab
        </Link>
        <nav
          aria-label="Navegación principal"
          className="flex items-center gap-5 font-medium md:gap-8"
        >
          <a href="#como-funciona" className={`${enlaceNav} max-md:hidden`}>
            Cómo funciona
          </a>
          <a href="#funciones" className={`${enlaceNav} max-lg:hidden`}>
            Funciones
          </a>
          <a href="#planes" className={`${enlaceNav} max-sm:hidden`}>
            Planes
          </a>
          <a href="#preguntas" className={`${enlaceNav} max-md:hidden`}>
            Preguntas
          </a>
          <Link
            href={probar.href}
            prefetch={false}
            className={cn(buttonVariants({ size: 'lg', className: 'min-h-11 px-4 text-base' }))}
          >
            {probar.texto}
          </Link>
        </nav>
      </div>
    </header>
  );
}

function Portada({ catalogo, probar }: Props & { readonly probar: Llamado }) {
  const precios = (catalogo?.planes ?? []).map(({ precioMensualCop }) => precioMensualCop);
  const conPrueba = (catalogo?.prueba.dias ?? 0) > 0;
  return (
    <section className="border-b bg-background">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[1.25fr_1fr] lg:gap-16 lg:py-20">
        <div>
          <h1>
            <span className="block text-lg font-medium text-primary">
              Software para talleres de motos y carros
            </span>
            <span className="mt-4 block max-w-3xl font-heading text-5xl leading-[1.02] font-medium tracking-tight sm:text-6xl sm:text-balance xl:text-7xl">
              Órdenes al día y clientes que aprueban desde el celular
            </span>
          </h1>
          <p className="mt-6 max-w-xl text-lg text-pretty text-muted-foreground sm:text-xl">
            Recibe el vehículo con fotos y firma, manda la cotización por un enlace y registra los
            pagos en la misma orden. Tu cliente no instala nada ni crea cuenta.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link
              href={probar.href}
              prefetch={false}
              className={cn(buttonVariants({ size: 'lg', className: 'min-h-13 px-6 text-lg' }))}
            >
              {probar.texto} <ArrowRight aria-hidden />
            </Link>
            <a
              href="#planes"
              className={cn(
                buttonVariants({
                  size: 'lg',
                  variant: 'outline',
                  className: 'min-h-13 px-6 text-lg',
                }),
              )}
            >
              Ver planes
            </a>
          </div>
          {precios.length > 0 && (
            <p className="mt-4 text-muted-foreground">
              {conPrueba && 'Sin tarjeta y cancelas cuando quieras. '}Desde{' '}
              {formatoPesos(Math.min(...precios))} al mes, IVA incluido.
            </p>
          )}
        </div>
        <figure className="mx-auto w-full max-w-[19rem]">
          <VideoDemo
            archivo={DEMO_PORTADA.archivo}
            titulo={DEMO_PORTADA.titulo}
            prioridad
            className="shadow-2xl shadow-grafito/25"
          />
          <figcaption className="mt-4 text-center text-muted-foreground">
            {DEMO_PORTADA.titulo}. {DEMO_PORTADA.texto}
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

function Cambios() {
  return (
    <section
      aria-labelledby="titulo-cambios"
      className="mx-auto grid max-w-7xl gap-10 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[1fr_2fr] lg:gap-16"
    >
      <h2 id="titulo-cambios" className={tituloSeccion}>
        Lo que hoy se pierde en los chats queda en la orden
      </h2>
      <ul className="divide-y border-y">
        {cambios.map(({ antes, ahora }) => (
          <li key={antes} className="grid gap-2 py-6 sm:grid-cols-2 sm:gap-8">
            <p className="text-pretty text-muted-foreground">{antes}</p>
            <p className="text-lg font-medium text-pretty">{ahora}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Tablero() {
  return (
    <section aria-labelledby="titulo-tablero" className="bg-grafito text-white">
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-24">
        <div className="grid gap-5 lg:grid-cols-2 lg:items-end lg:gap-16">
          <h2 id="titulo-tablero" className={tituloSeccion}>
            Mira qué vehículo espera y a quién le toca
          </h2>
          <p className="max-w-xl text-lg text-pretty text-white/80">
            Si alguien llama a preguntar por su moto, miras el tablero y respondes. Los trabajos van
            por estado y se resaltan los que esperan respuesta del cliente. Si se cae el internet,
            los cambios de estado se guardan y se envían cuando vuelve.
          </p>
        </div>
        <div className="mt-10">
          <MuestraTablero />
        </div>
      </div>
    </section>
  );
}

function Preguntas({ catalogo }: Props) {
  return (
    <section
      id="preguntas"
      aria-labelledby="titulo-preguntas"
      className="mx-auto grid max-w-7xl scroll-mt-20 gap-8 px-5 py-16 sm:px-8 sm:py-24 lg:grid-cols-[1fr_2fr] lg:gap-16"
    >
      <h2 id="titulo-preguntas" className={tituloSeccion}>
        Preguntas frecuentes
      </h2>
      <div className="border-t">
        {preguntasLanding(catalogo).map(({ pregunta, respuesta }) => (
          <details key={pregunta} className="group border-b">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-lg font-medium hover:text-primary">
              {pregunta}
              <ChevronDown
                aria-hidden
                className="size-5 shrink-0 text-primary transition-transform group-open:rotate-180 motion-reduce:transition-none"
              />
            </summary>
            <p className="max-w-2xl pb-5 text-pretty text-muted-foreground">{respuesta}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function Cierre({ probar }: { readonly probar: Llamado }) {
  return (
    <section aria-labelledby="titulo-cierre" className="bg-primary text-primary-foreground">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-14 sm:px-8 sm:py-20 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h2 id="titulo-cierre" className={tituloSeccion}>
            Recibe el próximo vehículo con TallerLab
          </h2>
          <p className="mt-4 max-w-xl text-lg text-pretty text-white/85">
            Crea tu taller y abre la primera orden. Si te trabas, escríbenos a{' '}
            <a href={`mailto:${CORREO_TALLERLAB}`} className="underline underline-offset-4">
              {CORREO_TALLERLAB}
            </a>
            .
          </p>
        </div>
        <Link
          href={probar.href}
          prefetch={false}
          className={cn(
            buttonVariants({
              size: 'lg',
              className:
                'min-h-13 bg-white px-6 text-lg text-primary hover:bg-white/90 focus-visible:ring-white/60',
            }),
          )}
        >
          {probar.texto} <ArrowRight aria-hidden />
        </Link>
      </div>
    </section>
  );
}

function Pie() {
  return (
    <footer className="bg-grafito text-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-6 sm:px-8">
        <span className="font-heading text-2xl font-bold">TallerLab</span>
        <nav aria-label="Contacto y privacidad" className="flex flex-wrap gap-x-6">
          <a
            href={`mailto:${CORREO_TALLERLAB}`}
            className="inline-flex min-h-11 items-center hover:underline"
          >
            {CORREO_TALLERLAB}
          </a>
          <Link href="/privacidad" className="inline-flex min-h-11 items-center hover:underline">
            Privacidad
          </Link>
        </nav>
      </div>
    </footer>
  );
}
