'use client';

import type { FichaPanelPlataforma, RestriccionPanel } from '@tallerlab/contracts';
import { type ReactNode, useCallback } from 'react';
import { formatoPesos } from '@/lib/formato';
import { useNombresPlan } from './catalogo-contexto';
import { FECHA, tope } from './comun';
import { ConfiguracionSoporte } from './configuracion-soporte';
import { EstadoTaller } from './estado-taller';
import { Historial } from './historial';
import { PersonalTaller } from './personal-taller';

const RESTRICCIONES: Record<RestriccionPanel, string> = {
  SUSPENDIDO: 'El taller está suspendido: nadie puede entrar.',
  FORZADA: 'Un administrador de la plataforma lo dejó en solo lectura. Cambia el modo de acceso.',
  EN_MORA: 'No se pudo cobrar la renovación. El taller debe actualizar su medio de pago.',
  PRUEBA_VENCIDA: 'La prueba venció sin un pago. Reactívala o espera la suscripción.',
  SIN_PAGO: 'No tiene un periodo pagado vigente. Vuelve a escribir cuando pague.',
};

export function Ficha({
  ficha,
  token,
  salir,
  alCambiar,
  children,
}: {
  readonly ficha: FichaPanelPlataforma;
  readonly token: string;
  readonly salir: () => void;
  readonly alCambiar: (ficha: FichaPanelPlataforma) => void;
  readonly children: ReactNode;
}) {
  const { taller, cobros, avisos, intervenciones } = ficha;
  const { efectivos } = ficha.limites;
  const nombres = useNombresPlan();
  const enfocar = useCallback((titulo: HTMLHeadingElement | null) => titulo?.focus(), []);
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
          {taller.subdominio} · Plan {nombres[taller.plan]}
        </p>
        {ficha.restriccion && (
          <p className="mt-2 rounded-lg bg-amber-500/12 px-3 py-2 text-sm">
            {RESTRICCIONES[ficha.restriccion]}
          </p>
        )}
      </header>
      <dl className="grid gap-3 rounded-lg border bg-muted/35 p-4 sm:grid-cols-2">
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
      </dl>
      {children}
      <PersonalTaller ficha={ficha} token={token} salir={salir} alCambiar={alCambiar} />
      <ConfiguracionSoporte ficha={ficha} token={token} salir={salir} alCambiar={alCambiar} />
      <div className="grid gap-4 md:grid-cols-2">
        <details className="rounded-lg border p-3">
          <summary className="cursor-pointer font-medium">Últimos cobros ({cobros.length})</summary>
          {cobros.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin cobros registrados.</p>
          ) : (
            <ul className="divide-y text-sm">
              {cobros.map((c) => (
                <li className="py-2" key={c.bill}>
                  <p>
                    {formatoPesos(c.valorCop)} · {c.estado.toLocaleLowerCase('es-CO')} ·{' '}
                    {nombres[c.plan]}
                  </p>
                  <p className="text-muted-foreground">
                    {FECHA(c.creadoEn)} · {c.bill}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </details>
        <details className="rounded-lg border p-3">
          <summary className="cursor-pointer font-medium">Últimos avisos ({avisos.length})</summary>
          {avisos.length === 0 ? (
            <p className="text-sm text-muted-foreground">Sin avisos registrados.</p>
          ) : (
            <ul className="divide-y text-sm">
              {avisos.map((a, i) => (
                <li className="py-2" key={i}>
                  <p>
                    {a.tipo.replaceAll('_', ' ').toLocaleLowerCase('es-CO')}
                    {a.canal ? ` · ${a.canal}` : ''}
                  </p>
                  <p className="text-muted-foreground">{FECHA(a.enviadoEn)}</p>
                </li>
              ))}
            </ul>
          )}
        </details>
      </div>
      <section className="space-y-2">
        <h3 className="font-medium">Historial de soporte</h3>
        {intervenciones.length === 0 ? (
          <p className="text-sm text-muted-foreground">Sin intervenciones registradas.</p>
        ) : (
          <Historial intervenciones={intervenciones} />
        )}
      </section>
    </div>
  );
}
