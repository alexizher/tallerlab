'use client';

import type {
  AccionPanelTaller,
  FichaPanelPlataforma,
  RestriccionPanel,
} from '@tallerlab/contracts';
import { useCallback, useState } from 'react';
import { formatoPesos } from '@/lib/formato';
import { ACCIONES } from './acciones';
import { AccionesTaller } from './acciones-taller';
import { useNombresPlan } from './catalogo-contexto';
import { FECHA, FUNCIONES, tope } from './comun';
import { ConfiguracionSoporte } from './configuracion-soporte';
import { EstadoTaller } from './estado-taller';
import { HistorialTaller } from './historial-taller';
import { PersonalTaller } from './personal-taller';
import { Pestanas } from './pestanas';
import type { VistaTaller } from './ubicacion-panel';

const RESTRICCIONES: Record<RestriccionPanel, string> = {
  SUSPENDIDO: 'El taller está suspendido: nadie puede entrar.',
  FORZADA: 'Un administrador de la plataforma lo dejó en solo lectura. Cambia el modo de acceso.',
  EN_MORA: 'No se pudo cobrar la renovación. El taller debe actualizar su medio de pago.',
  PRUEBA_VENCIDA: 'La prueba venció sin un pago. Reactívala o espera la suscripción.',
  SIN_PAGO: 'No tiene un periodo pagado vigente. Vuelve a escribir cuando pague.',
};

const VISTAS = [
  ['suscripcion', 'Suscripción'],
  ['accesos', 'Accesos'],
  ['configuracion', 'Configuración'],
  ['historial', 'Historial'],
] as const satisfies readonly (readonly [VistaTaller, string])[];

/** Cómo va el taller y lo que soporte puede cambiarle, una vista a la vez. */
export function Ficha({
  ficha,
  vista,
  token,
  salir,
  alVer,
  alCambiar,
  aplicar,
}: {
  readonly ficha: FichaPanelPlataforma;
  readonly vista: VistaTaller;
  readonly token: string;
  readonly salir: () => void;
  readonly alVer: (vista: VistaTaller) => void;
  readonly alCambiar: (ficha: FichaPanelPlataforma) => void;
  readonly aplicar: (accion: AccionPanelTaller) => Promise<boolean | undefined>;
}) {
  const { taller } = ficha;
  const nombres = useNombresPlan();
  const enfocar = useCallback((titulo: HTMLHeadingElement | null) => titulo?.focus(), []);
  // La configuración se carga al abrirla y luego se conserva con lo que se esté escribiendo.
  const [conConfiguracion, setConConfiguracion] = useState(vista === 'configuracion');
  if (vista === 'configuracion' && !conConfiguracion) setConConfiguracion(true);
  return (
    <div className="space-y-5">
      <header>
        <div className="flex flex-wrap items-center gap-2">
          <h2
            className="font-heading text-2xl font-semibold tracking-tight focus:outline-none"
            ref={enfocar}
            tabIndex={-1}
          >
            {taller.nombre}
          </h2>
          <EstadoTaller estado={taller.estado} />
        </div>
        <p className="text-sm text-muted-foreground">
          {taller.subdominio} ·{' '}
          {taller.personalizado
            ? `Plan personalizado, sobre ${nombres[taller.plan]}`
            : `Plan ${nombres[taller.plan]}`}
        </p>
        {ficha.restriccion && (
          <p className="mt-2 rounded-lg bg-amber-500/12 px-3 py-2 text-sm">
            {RESTRICCIONES[ficha.restriccion]}
          </p>
        )}
      </header>
      <Pestanas nombre="Vistas del taller" opciones={VISTAS} actual={vista} alElegir={alVer} />
      <div
        hidden={vista !== 'suscripcion'}
        className="grid items-start gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
      >
        <Situacion ficha={ficha} />
        <AccionesTaller ficha={ficha} aplicar={aplicar} />
      </div>
      <div hidden={vista !== 'accesos'}>
        <PersonalTaller ficha={ficha} token={token} salir={salir} alCambiar={alCambiar} />
      </div>
      {conConfiguracion && (
        <div hidden={vista !== 'configuracion'}>
          <ConfiguracionSoporte ficha={ficha} token={token} salir={salir} alCambiar={alCambiar} />
        </div>
      )}
      {vista === 'historial' && <HistorialTaller ficha={ficha} token={token} salir={salir} />}
    </div>
  );
}

/** Cómo está hoy la suscripción del taller. */
function Situacion({ ficha }: { readonly ficha: FichaPanelPlataforma }) {
  const { taller } = ficha;
  const { efectivos } = ficha.limites;
  const nombres = useNombresPlan();
  const ultimo = ficha.intervenciones[0];
  return (
    <dl className="grid content-start gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-1">
      <div>
        <dt className="text-xs font-medium text-muted-foreground">Facturación actual</dt>
        <dd className="font-semibold tabular-nums">
          {ficha.exentoCobro
            ? ficha.gratisHasta
              ? `Gratis hasta ${FECHA(ficha.gratisHasta)}`
              : 'Gratis de por vida'
            : `${formatoPesos(ficha.precioMensualCop)} COP / mes`}
        </dd>
        <dd className="text-xs text-muted-foreground">
          {ficha.precioMensualEspecialCop === null ? 'Tarifa del plan' : 'Precio especial'}
          {ficha.exentoCobro && ` · ${formatoPesos(ficha.precioMensualCop)} COP / mes`}
        </dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-muted-foreground">
          Renovación automática prevista
        </dt>
        <dd className="font-semibold tabular-nums">
          {taller.proximoCobro ? FECHA(taller.proximoCobro) : 'Sin cobro programado'}
        </dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-muted-foreground">Siguiente cobro</dt>
        <dd className="font-semibold tabular-nums">
          {nombres[ficha.cobroSiguiente.plan]} · {formatoPesos(ficha.cobroSiguiente.valorCop)} COP
        </dd>
        <dd className="text-xs text-muted-foreground">
          {ficha.cobroSiguiente.enCurso
            ? 'Hay un intento en curso; conserva su plan y su importe.'
            : ficha.planSiguiente
              ? `Cambio programado al plan ${nombres[ficha.planSiguiente]}.`
              : 'Mismo plan.'}
        </dd>
      </div>
      <div>
        <dt className="text-xs font-medium text-muted-foreground">Límites en uso</dt>
        <dd className="text-sm">
          Usuarios: {tope(efectivos.usuarios)} · Bahías: {tope(efectivos.bahias)} · WhatsApp:{' '}
          {efectivos.whatsappMes} al mes
        </dd>
        <dd className="text-sm">
          Funciones: {efectivos.funciones.map((f) => FUNCIONES[f]).join(', ') || 'ninguna extra'}
        </dd>
        <dd className="text-xs text-muted-foreground">
          {Object.keys(ficha.limites.ajustes).length > 0
            ? 'Con ajustes propios del taller.'
            : 'Los del plan.'}
        </dd>
      </div>
      {taller.pruebaHasta && (
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Fin de la prueba</dt>
          <dd className="text-sm tabular-nums">{FECHA(taller.pruebaHasta)}</dd>
        </div>
      )}
      {taller.ultimoPago && (
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Último pago aprobado</dt>
          <dd className="text-sm tabular-nums">{FECHA(taller.ultimoPago)}</dd>
        </div>
      )}
      {ultimo && (
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Último cambio de soporte</dt>
          <dd className="text-sm">{ACCIONES[ultimo.accion] ?? ultimo.accion}</dd>
          <dd className="text-xs text-muted-foreground tabular-nums">{FECHA(ultimo.fecha)}</dd>
        </div>
      )}
    </dl>
  );
}
