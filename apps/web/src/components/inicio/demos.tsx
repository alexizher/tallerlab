import { DEMOS } from '@/lib/demos-landing';
import { VideoDemo } from './video-demo';

/** En el celular las tarjetas se deslizan de lado; en pantallas anchas van en cuadrícula. */
export function Demos() {
  return (
    <section
      id="como-funciona"
      aria-labelledby="titulo-funciona"
      className="scroll-mt-20 border-y bg-background"
    >
      <div className="mx-auto max-w-7xl py-16 sm:py-24">
        <div className="px-5 sm:px-8">
          <h2
            id="titulo-funciona"
            className="font-heading text-4xl leading-none font-medium text-balance sm:text-5xl"
          >
            Cómo funciona
          </h2>
          <p className="mt-4 max-w-2xl text-lg text-pretty text-muted-foreground">
            Seis demos cortos, grabados en la aplicación con un taller de ejemplo. Tienen subtítulos
            y no llevan sonido.
          </p>
        </div>
        <ol className="mt-10 flex snap-x snap-mandatory scroll-px-5 gap-5 overflow-x-auto px-5 pb-4 sm:scroll-px-8 sm:px-8 lg:grid lg:grid-cols-3 lg:gap-x-10 lg:gap-y-16 lg:overflow-visible lg:pb-0">
          {DEMOS.map(({ archivo, titulo, texto, pasos }, i) => (
            <li key={archivo} className="w-[17.5rem] shrink-0 snap-start sm:w-[19rem] lg:w-auto">
              <VideoDemo
                archivo={archivo}
                titulo={titulo}
                className="lg:mx-auto lg:max-w-[19rem]"
              />
              <h3 className="mt-6 font-heading text-2xl font-semibold">
                <span className="text-primary">{i + 1}.</span> {titulo}
              </h3>
              <p className="mt-1.5 text-lg text-pretty">{texto}</p>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-muted-foreground marker:text-primary">
                {pasos.map((paso) => (
                  <li key={paso}>{paso}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
