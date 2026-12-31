import { fechaLarga, pesos, type Configuracion } from './esquemas';

/** Estado del plan: valor, prueba, cobertura y qué pasa si se paga hoy. */
export function ResumenPlan({ config }: { config: Configuracion }) {
  const enPrueba =
    config.pruebaHasta &&
    (!config.periodoPagadoHasta || config.pruebaHasta > config.periodoPagadoHasta);
  return (
    <div className="grid gap-3 rounded-lg border border-border bg-card p-4 text-sm md:p-5">
      <p>
        Suscripción del taller <strong>{config.taller.nombre}</strong>{' '}
        <span className="text-muted-foreground">({window.location.host})</span>
      </p>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-heading text-lg font-semibold">
          Plan {config.planActualNombre}
          {config.personalizado && ' personalizado'}
        </span>
        <strong className="text-lg">
          {config.exentoCobro ? 'Gratis' : `${pesos(config.valorCop)} / mes`}
        </strong>
      </div>
      {config.planNombre !== config.planActualNombre && (
        <p>
          El siguiente pago pasa tu taller al plan <strong>{config.planNombre}</strong>. El valor de
          arriba es el de ese plan.
        </p>
      )}
      {config.exentoCobro && (
        <p>
          {config.gratisHasta
            ? `Acceso gratuito hasta el ${fechaLarga(config.gratisHasta)}.`
            : 'Acceso gratuito sin vencimiento.'}
        </p>
      )}
      {enPrueba && !config.exentoCobro && (
        <p>
          {new Date(config.pruebaHasta!) > new Date()
            ? 'Prueba gratis hasta'
            : 'La prueba gratis terminó el'}{' '}
          <strong>{fechaLarga(config.pruebaHasta)}</strong>.
        </p>
      )}
      {config.periodoPagadoDesde && config.periodoPagadoHasta && (
        <p>
          Cobertura pagada: {fechaLarga(config.periodoPagadoDesde)} –{' '}
          {fechaLarga(config.periodoPagadoHasta)}.
        </p>
      )}
      {!config.exentoCobro && (
        <p className="text-muted-foreground">
          Si activas ahora, se cobrarán {pesos(config.valorCop)} hoy. Este pago cubre desde{' '}
          {fechaLarga(config.periodoInicioSiguiente)} hasta {fechaLarga(config.periodoFinSiguiente)}
          ; la siguiente renovación, si la autorizas, sería el{' '}
          {fechaLarga(config.proximoCobroSiPagaHoy)}.
        </p>
      )}
    </div>
  );
}
