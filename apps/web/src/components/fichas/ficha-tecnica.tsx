'use client';

import { type FichaTecnica, idFicha } from '@tallerlab/contracts';
import { CalendarCheck, Cog, Droplet, List, type LucideIcon, Wrench } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { porGrupo } from './agrupar';
import { DatosEnRenglon, Origenes } from './dato-grande';
import { DibujoLlantas } from './dibujo-llantas';
import { GrupoALaMano } from './grupo-a-la-mano';
import { KitDeArrastre } from './kit-de-arrastre';
import { ListaTorques } from './lista-torques';
import { MapaTorques } from './mapa-torques';
import { RevisionPorKm } from './revision-por-km';
import { torquesEnLaMoto } from './puntos-de-apriete';
import type { VistaDeFicha } from './ubicacion';
import {
  A_LA_MANO,
  esDeCorrea,
  esDeUnManual,
  llantasDeCarro,
  llevaKit,
  origenesDeFicha,
} from './vista';

const BOTONES: readonly { vista: VistaDeFicha; nombre: string; Icono: LucideIcon }[] = [
  { vista: 'mano', nombre: 'A la mano', Icono: Droplet },
  { vista: 'torques', nombre: 'Torques', Icono: Wrench },
  { vista: 'revision', nombre: 'Revisión', Icono: CalendarCheck },
  { vista: 'kit', nombre: 'Kit', Icono: Cog },
  { vista: 'mas', nombre: 'Más', Icono: List },
];

/** Botones para pasar de una parte a otra: abajo en celular y tablet, arriba en computador. */
function Botones({
  botones,
  activa,
  alElegir,
  className,
  classBoton,
}: {
  readonly botones: typeof BOTONES;
  readonly activa: VistaDeFicha;
  readonly alElegir: (vista: VistaDeFicha) => void;
  readonly className: string;
  readonly classBoton: string;
}) {
  return (
    <nav aria-label="Partes de la ficha" className={cn('flex gap-1', className)}>
      {botones.map(({ vista, nombre, Icono }) => (
        <button
          key={vista}
          type="button"
          aria-pressed={activa === vista}
          onClick={() => alElegir(vista)}
          className={cn(
            'flex min-w-0 flex-1 items-center justify-center rounded-lg font-medium',
            classBoton,
          )}
        >
          <Icono aria-hidden className="size-6" />
          {nombre}
        </button>
      ))}
    </nav>
  );
}

export function VistaFicha({
  ficha,
  vista: pedida,
  alCambiarVista,
  km,
  volver,
}: {
  readonly ficha: FichaTecnica;
  readonly vista: VistaDeFicha;
  readonly alCambiarVista: (vista: VistaDeFicha) => void;
  /** Kilometraje con que entró el vehículo, si la ficha se abre desde su orden. */
  readonly km?: number;
  /** Enlace para salir de la ficha; comparte renglón con el nombre. */
  readonly volver: ReactNode;
}) {
  const grupos = porGrupo(ficha.datos);
  const esCarro = ficha.tipo === 'CARRO';
  const aLaMano = esCarro ? [...A_LA_MANO, 'Frenos'] : A_LA_MANO;
  const principales = grupos.filter(([g]) => aLaMano.includes(g) && g !== 'Llantas');
  const llantas = esCarro
    ? llantasDeCarro(ficha)
    : ficha.datos.filter((d) => d.grupo === 'Llantas');
  const resto = grupos.filter(([g]) => !aLaMano.includes(g));
  const origenes = origenesDeFicha(ficha);
  const unicoManual = esDeUnManual(ficha);
  const puntos = esCarro ? [] : torquesEnLaMoto(ficha);
  const conKit = llevaKit(ficha);
  // La dirección puede traer el kit de otra moto: sin esto, la pantalla quedaría vacía.
  const vista = !conKit && pedida === 'kit' ? 'mano' : pedida;
  const botones = BOTONES.filter((b) => b.vista !== 'kit' || conKit);
  // En pantalla ancha "A la mano" está siempre a la izquierda; a la derecha va la parte escogida.
  const alLado = vista === 'mano' ? 'revision' : vista;
  const verParte = (parte: VistaDeFicha) =>
    cn(
      'flex min-w-0 flex-col gap-2.5',
      vista !== parte && 'max-lg:hidden',
      alLado !== parte && 'lg:hidden',
    );

  return (
    // Hasta tablet deja libre el alto de la barra de botones, para que no tape el último dato.
    <article className="flex flex-col gap-4 max-lg:pb-24">
      <header className="flex items-center gap-1 md:gap-3">
        {volver}
        <div>
          <h1 className="font-heading text-3xl leading-none font-medium md:text-4xl">
            {ficha.marca} {ficha.modelo}
          </h1>
          {(ficha.variantes.length > 0 || ficha.anios) && (
            <p className="mt-1 text-sm text-muted-foreground">
              {[ficha.variantes.join(', '), ficha.anios].filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
      </header>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
        <section
          aria-label="A la mano"
          className={cn('flex min-w-0 flex-col gap-2.5', vista !== 'mano' && 'max-lg:hidden')}
        >
          <h2 className="sr-only">A la mano</h2>
          {principales.length > 0 && (
            <div className="divide-y rounded-xl bg-card">
              {principales.map(([grupo, datos]) => (
                <GrupoALaMano key={grupo} grupo={grupo} datos={datos} unicoManual={unicoManual} />
              ))}
            </div>
          )}
          {esCarro && llantas.length > 0 && (
            <div className="rounded-xl bg-card">
              <GrupoALaMano grupo="Llantas" datos={llantas} unicoManual={unicoManual} />
            </div>
          )}
          {!esCarro && (
            <DibujoLlantas datos={llantas} scooter={esDeCorrea(ficha)} unicoManual={unicoManual} />
          )}
        </section>

        <div className={cn('flex min-w-0 flex-col gap-3', vista === 'mano' && 'max-lg:hidden')}>
          <Botones
            botones={botones.filter((b) => b.vista !== 'mano')}
            activa={alLado}
            alElegir={alCambiarVista}
            className="max-lg:hidden"
            classBoton="min-h-14 gap-2 bg-card text-lg active:bg-accent aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          />
          <section aria-label="Revisión por kilometraje" className={verParte('revision')}>
            <h2 className="sr-only">Revisión por kilometraje</h2>
            <RevisionPorKm
              key={idFicha(ficha)}
              mantenimiento={ficha.mantenimiento}
              unicoManual={unicoManual}
              {...(km !== undefined && { km })}
            />
          </section>
          <section aria-label="Torques de apriete" className={verParte('torques')}>
            <h2 className="sr-only">Torques de apriete</h2>
            {puntos.length > 0 && (
              <MapaTorques key={idFicha(ficha)} puntos={puntos} unicoManual={unicoManual} />
            )}
            <ListaTorques torques={ficha.torques} unicoManual={unicoManual} />
          </section>
          {conKit && (
            <div className={verParte('kit')}>
              <KitDeArrastre key={idFicha(ficha)} ficha={ficha} />
            </div>
          )}
          <section aria-label="Más datos" className={verParte('mas')}>
            <h2 className="sr-only">Más datos</h2>
            <div className="divide-y rounded-xl bg-card">
              {resto.map(([grupo, datos]) => (
                <section key={grupo} className="flex flex-col gap-1.5 px-4 py-3">
                  <div className="flex items-baseline justify-between gap-3">
                    <h3 className="font-semibold">{grupo}</h3>
                    <Origenes datos={datos} unicoManual={unicoManual} />
                  </div>
                  <DatosEnRenglon datos={datos} />
                </section>
              ))}
            </div>
            <p className="text-sm text-muted-foreground">Datos tomados de: {origenes.join(', ')}</p>
          </section>
        </div>
      </div>

      <Botones
        botones={botones}
        activa={vista}
        alElegir={alCambiarVista}
        className="fixed inset-x-0 bottom-0 z-20 bg-grafito p-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] md:left-56 lg:hidden"
        classBoton="min-h-17 flex-col gap-1 text-sm text-sidebar-foreground active:bg-sidebar-accent aria-pressed:bg-white aria-pressed:text-grafito md:text-base"
      />
    </article>
  );
}
