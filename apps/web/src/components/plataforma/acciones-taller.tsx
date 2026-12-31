'use client';

import {
  type AccionPanelTaller,
  accionPanelTaller,
  type FichaPanelPlataforma,
  type PlanTaller,
  planTaller,
} from '@tallerlab/contracts';
import { type FormEvent, useCallback, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatoPesos } from '@/lib/formato';
import { ACCIONES_TALLER } from './acciones';
import { CamposAjustes, CamposLimites } from './campos-limites';
import { useNombresPlan } from './catalogo-contexto';
import { CLASE_SELECT, ESTADOS, FECHA, FUNCIONES, textoError, tope } from './comun';
import { leerAjustes, leerLimites } from './formularios';

export function AccionesTaller({
  ficha,
  aplicar,
}: {
  readonly ficha: FichaPanelPlataforma;
  readonly aplicar: (accion: AccionPanelTaller) => Promise<boolean | undefined>;
}) {
  const [tipo, setTipo] = useState('CAMBIAR_ACCESO');
  const [ocupada, setOcupada] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [temporal, setTemporal] = useState(false);
  const [porConfirmar, setPorConfirmar] = useState<AccionPanelTaller | null>(null);
  const formularioActivo = useRef<HTMLFormElement>(null);
  const enfocarRevision = useCallback((titulo: HTMLHeadingElement | null) => titulo?.focus(), []);
  const esAcceso = tipo === 'CAMBIAR_ACCESO';
  const iniciarPrueba = tipo === 'INICIAR_PRUEBA';
  const usaDias = iniciarPrueba || tipo === 'AMPLIAR_PRUEBA' || tipo === 'REACTIVAR_PRUEBA';
  const conceder = tipo === 'CONCEDER_GRATUIDAD';
  const cambiarPrecio = tipo === 'CAMBIAR_PRECIO';
  const cambiarPlan = tipo === 'CAMBIAR_PLAN';
  const ajustar = tipo === 'AJUSTAR_LIMITES';
  const personalizar = tipo === 'PERSONALIZAR_PLAN';
  const nombres = useNombresPlan();
  const { pruebaVigente } = ficha;
  if (ficha.taller.estado === 'SUSPENDIDO')
    return (
      <p className="rounded-xl border bg-card p-4 text-sm sm:p-5">
        El taller está suspendido y no admite cambios de suscripción desde el panel.
      </p>
    );

  function revisar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formulario = e.currentTarget;
    const f = new FormData(formulario);
    const hasta = f.get('hasta');
    const vencimiento = typeof hasta === 'string' && hasta ? new Date(hasta) : null;
    const valorCop = f.get('valorCop');
    const datos = accionPanelTaller.safeParse({
      tipo,
      motivo: f.get('motivo'),
      ...(esAcceso ? { modo: f.get('modo') } : {}),
      ...(usaDias ? { dias: Number(f.get('dias')) } : {}),
      ...(iniciarPrueba ? { plan: f.get('plan') } : {}),
      ...(conceder ? { hasta: vencimiento?.toISOString() ?? null } : {}),
      ...(cambiarPlan ? { plan: f.get('plan'), cuando: f.get('cuando') } : {}),
      ...(ajustar ? { ajustes: leerAjustes(f) } : {}),
      ...(personalizar ? { limites: leerLimites(f), valorCop: Number(valorCop) } : {}),
      ...(cambiarPrecio ? { valorCop: valorCop === '' ? null : Number(valorCop) } : {}),
    });
    if (!datos.success) {
      setError('Revisa los datos de la acción.');
      return;
    }
    setError(null);
    setAviso(null);
    setPorConfirmar(datos.data);
  }

  async function confirmar() {
    if (!porConfirmar) return;
    setOcupada(true);
    setError(null);
    try {
      if (await aplicar(porConfirmar)) {
        formularioActivo.current?.reset();
        setTipo('CAMBIAR_ACCESO');
        setTemporal(false);
        setPorConfirmar(null);
        setAviso('Cambio guardado en el historial de soporte.');
      }
    } catch (fallo) {
      setError(textoError(fallo));
    } finally {
      setOcupada(false);
    }
  }

  return (
    <section className="space-y-3 rounded-xl border bg-card p-4 sm:p-5">
      <h3 className="font-heading text-lg font-semibold">Cambiar suscripción o acceso</h3>
      <form ref={formularioActivo} onSubmit={revisar} className="space-y-3">
        <fieldset disabled={porConfirmar !== null} className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor="panel-tipo-accion">Acción</label>
            <select
              id="panel-tipo-accion"
              value={tipo}
              onChange={(e) => {
                setTipo(e.target.value);
                setAviso(null);
                setError(null);
              }}
              className={CLASE_SELECT}
            >
              <optgroup label="Acceso">
                <option value="CAMBIAR_ACCESO">{ACCIONES_TALLER.CAMBIAR_ACCESO}</option>
              </optgroup>
              <optgroup label="Suscripción">
                <option value="PERSONALIZAR_PLAN">
                  {ficha.taller.personalizado
                    ? 'Cambiar plan personalizado'
                    : 'Crear plan personalizado'}
                </option>
                {ficha.taller.personalizado && (
                  <option value="QUITAR_PERSONALIZADO">
                    {ACCIONES_TALLER.QUITAR_PERSONALIZADO}
                  </option>
                )}
                <option value="CAMBIAR_PLAN">{ACCIONES_TALLER.CAMBIAR_PLAN}</option>
                <option value="AJUSTAR_LIMITES">{ACCIONES_TALLER.AJUSTAR_LIMITES}</option>
                <option value="CAMBIAR_PRECIO">{ACCIONES_TALLER.CAMBIAR_PRECIO}</option>
                {!ficha.exentoCobro &&
                  (pruebaVigente ? (
                    <>
                      <option value="AMPLIAR_PRUEBA">{ACCIONES_TALLER.AMPLIAR_PRUEBA}</option>
                      <option value="TERMINAR_PRUEBA">{ACCIONES_TALLER.TERMINAR_PRUEBA}</option>
                    </>
                  ) : (
                    <>
                      <option value="INICIAR_PRUEBA">{ACCIONES_TALLER.INICIAR_PRUEBA}</option>
                      {ficha.taller.pruebaHasta && (
                        <option value="REACTIVAR_PRUEBA">{ACCIONES_TALLER.REACTIVAR_PRUEBA}</option>
                      )}
                    </>
                  ))}
                <option value="CONCEDER_GRATUIDAD">
                  {ficha.exentoCobro ? 'Cambiar gratuidad' : ACCIONES_TALLER.CONCEDER_GRATUIDAD}
                </option>
                {ficha.exentoCobro && (
                  <option value="RETIRAR_GRATUIDAD">{ACCIONES_TALLER.RETIRAR_GRATUIDAD}</option>
                )}
              </optgroup>
            </select>
          </div>
          {esAcceso && (
            <div className="flex flex-col gap-1 text-sm">
              <label htmlFor="panel-modo-acceso">Modo de acceso</label>
              <select
                id="panel-modo-acceso"
                name="modo"
                key={ficha.modoAcceso}
                defaultValue={ficha.modoAcceso}
                className={CLASE_SELECT}
              >
                <option value="AUTOMATICO">Según la suscripción</option>
                <option value="SOLO_LECTURA">Forzar solo lectura</option>
                <option value="ACTIVO">Habilitar escritura</option>
              </select>
            </div>
          )}
          {usaDias && (
            <label className="flex flex-col gap-1 text-sm">
              <span>Días</span>
              <Input name="dias" type="number" min={1} max={365} required />
            </label>
          )}
          {iniciarPrueba && (
            <label className="flex flex-col gap-1 text-sm">
              Plan de la prueba
              <select name="plan" defaultValue={ficha.taller.plan} className={CLASE_SELECT}>
                <OpcionesPlan />
              </select>
            </label>
          )}
          {cambiarPlan && (
            <>
              <label className="flex flex-col gap-1 text-sm">
                Plan nuevo
                <select
                  name="plan"
                  defaultValue={ficha.planSiguiente ?? ficha.planAsignado}
                  className={CLASE_SELECT}
                >
                  <OpcionesPlan />
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm">
                Desde cuándo
                <select name="cuando" defaultValue="PROXIMO_PERIODO" className={CLASE_SELECT}>
                  <option value="PROXIMO_PERIODO">Desde el próximo periodo</option>
                  <option value="AHORA">Desde ahora</option>
                </select>
              </label>
            </>
          )}
          {personalizar && (
            <>
              <label className="flex flex-col gap-1 text-sm sm:col-span-2">
                <span>Valor mensual en COP</span>
                <Input
                  name="valorCop"
                  type="number"
                  min={1}
                  max={100_000_000}
                  defaultValue={ficha.precioMensualCop}
                  required
                />
              </label>
              <CamposLimites plan={ficha.limites.efectivos} />
            </>
          )}
          {ajustar && <CamposAjustes limites={ficha.limites} />}
          {conceder && (
            <label className="flex flex-col gap-1 text-sm">
              Vigencia
              <select
                value={temporal ? 'temporal' : 'indefinida'}
                onChange={(e) => setTemporal(e.target.value === 'temporal')}
                className={CLASE_SELECT}
              >
                <option value="indefinida">De por vida</option>
                <option value="temporal">Hasta una fecha</option>
              </select>
            </label>
          )}
          {conceder && temporal && (
            <label className="flex flex-col gap-1 text-sm">
              <span>Fin de la gratuidad (hora local)</span>
              <Input name="hasta" type="datetime-local" required />
            </label>
          )}
          {cambiarPrecio && (
            <label className="flex flex-col gap-1 text-sm">
              <span>Precio mensual en COP</span>
              <Input
                name="valorCop"
                type="number"
                min={1}
                max={2_147_483_647}
                defaultValue={ficha.precioMensualEspecialCop ?? ''}
                placeholder="Tarifa del plan"
                aria-describedby="panel-ayuda-precio"
              />
            </label>
          )}
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span>Motivo</span>
            <Input name="motivo" minLength={3} maxLength={500} required />
          </label>
          {!porConfirmar && (
            <Button type="submit" className="w-fit">
              Revisar cambio
            </Button>
          )}
        </fieldset>
        {cambiarPrecio && (
          <p id="panel-ayuda-precio" className="text-sm text-muted-foreground">
            Deja el precio vacío para volver a la tarifa del plan. El cambio se aplica al siguiente
            cobro que se genere.
          </p>
        )}
      </form>
      {porConfirmar && (
        <div className="space-y-3 rounded-lg border border-primary/25 bg-primary/5 p-4">
          <h4 ref={enfocarRevision} tabIndex={-1} className="font-semibold focus:outline-none">
            {ACCIONES_TALLER[porConfirmar.tipo]} · {ficha.taller.nombre}
          </h4>
          <EfectoAccion accion={porConfirmar} ficha={ficha} nombres={nombres} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={ocupada} onClick={() => void confirmar()}>
              {ocupada ? 'Guardando…' : 'Confirmar cambio'}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={ocupada}
              onClick={() => setPorConfirmar(null)}
            >
              Volver a editar
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {aviso && (
        <p role="status" className="text-sm">
          {aviso}
        </p>
      )}
    </section>
  );
}

function EfectoAccion({
  accion,
  ficha,
  nombres,
}: {
  readonly nombres: Readonly<Record<PlanTaller, string>>;
  readonly accion: AccionPanelTaller;
  readonly ficha: FichaPanelPlataforma;
}) {
  if (accion.tipo === 'CAMBIAR_PRECIO') {
    return (
      <p className="text-sm">
        Tarifa mensual de <strong>{formatoPesos(ficha.precioMensualCop)} COP</strong> a{' '}
        <strong>{formatoPesos(accion.valorCop ?? ficha.precioPlanCop)} COP</strong>. Se usará al
        generar un cobro nuevo.
      </p>
    );
  }
  if (accion.tipo === 'PERSONALIZAR_PLAN') {
    const { usuarios, bahias, whatsappMes, funciones } = accion.limites;
    return (
      <div className="space-y-2 text-sm">
        <p>
          <strong>{formatoPesos(accion.valorCop)} COP al mes</strong> desde el siguiente cobro que
          se genere. Los límites y funciones rigen al guardar y no cambian con el plan.
        </p>
        <p>
          Usuarios: {tope(usuarios)} · Bahías: {tope(bahias)} · WhatsApp: {whatsappMes} al mes
        </p>
        <p>
          Funciones: {funciones.map((funcion) => FUNCIONES[funcion]).join(', ') || 'ninguna extra'}
        </p>
      </div>
    );
  }
  if (accion.tipo === 'QUITAR_PERSONALIZADO') {
    return (
      <p className="text-sm">
        El taller vuelve a los límites y funciones del plan {nombres[ficha.taller.plan]} al guardar,
        y a su tarifa de <strong>{formatoPesos(ficha.precioPlanCop)} COP</strong> en el siguiente
        cobro que se genere.
      </p>
    );
  }
  if (accion.tipo === 'CAMBIAR_PLAN') {
    return <EfectoCambioPlan accion={accion} ficha={ficha} nombres={nombres} />;
  }
  if (accion.tipo === 'AJUSTAR_LIMITES') {
    return (
      <p className="text-sm">
        {Object.keys(accion.ajustes).length === 0
          ? 'El taller vuelve a los límites y funciones de su plan al guardar.'
          : 'Los ajustes rigen al guardar y se mantienen aunque cambie de plan. Lo que ya existe por encima de un tope nuevo se conserva.'}
      </p>
    );
  }
  if (accion.tipo === 'CONCEDER_GRATUIDAD') {
    return (
      <p className="text-sm">
        {accion.hasta ? `Gratis hasta el ${FECHA(accion.hasta)}.` : 'Gratis de por vida.'} Los
        cobros que ya comenzaron seguirán su trámite.
      </p>
    );
  }
  if (accion.tipo === 'RETIRAR_GRATUIDAD' && ficha.alRetirarGratuidad) {
    const { estado, proximoCobro } = ficha.alRetirarGratuidad;
    return (
      <p className="text-sm">
        El taller quedará <strong>{ESTADOS[estado].toLowerCase()}</strong> con una tarifa mensual de{' '}
        <strong>{formatoPesos(ficha.precioMensualCop)} COP</strong>.
        {proximoCobro
          ? ` La renovación podrá cobrarse desde el ${FECHA(proximoCobro)}.`
          : ' El taller no tiene una renovación automática programada.'}
      </p>
    );
  }
  if ('dias' in accion) {
    return (
      <p className="text-sm">
        {accion.dias} días de prueba
        {accion.tipo === 'INICIAR_PRUEBA' ? ` en el plan ${nombres[accion.plan]}` : ''}.
      </p>
    );
  }
  return (
    <p className="text-sm">
      {accion.tipo === 'TERMINAR_PRUEBA'
        ? 'La prueba vencerá al guardar.'
        : 'El nuevo modo de acceso tendrá efecto al guardar.'}
    </p>
  );
}

function OpcionesPlan() {
  const nombres = useNombresPlan();
  return planTaller.options.map((plan) => (
    <option key={plan} value={plan}>
      {nombres[plan]}
    </option>
  ));
}

function EfectoCambioPlan({
  accion,
  ficha,
  nombres,
}: {
  readonly accion: Extract<AccionPanelTaller, { tipo: 'CAMBIAR_PLAN' }>;
  readonly ficha: FichaPanelPlataforma;
  readonly nombres: Readonly<Record<PlanTaller, string>>;
}) {
  const nombre = nombres[accion.plan];
  if (accion.cuando === 'AHORA')
    return (
      <p className="text-sm">
        Los límites y funciones del plan <strong>{nombre}</strong> rigen al guardar. No se cobra ni
        se devuelve dinero, y el periodo pagado conserva su fecha. La tarifa nueva se usa en el
        siguiente cobro que se genere.
      </p>
    );
  if (accion.plan === ficha.planAsignado)
    return (
      <p className="text-sm">
        El taller sigue en el plan <strong>{nombre}</strong>. Si había un cambio programado, se
        cancela.
      </p>
    );
  return (
    <p className="text-sm">
      El plan <strong>{nombre}</strong> empieza con el siguiente periodo pagado. Hasta entonces rige
      el plan {nombres[ficha.planAsignado]}. Un cobro que ya comenzó conserva su plan y su importe.
    </p>
  );
}
