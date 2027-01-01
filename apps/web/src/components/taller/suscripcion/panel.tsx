'use client';

import { datosPagador, type DatosPagador, type TarjetaVisible } from '@tallerlab/contracts';
import Script from 'next/script';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  anotarRechazo,
  asegurarSesionTokenizacionPagoSim,
  leerRechazoTarjeta,
  minutosDeEspera,
} from '@/lib/pagosim';
import { registrarTarjetaRechazada } from '@/lib/registro';
import { useSesion } from '@/lib/sesion';
import { tarjetaVisibleDe } from '@/lib/tarjeta';
import {
  checkoutSchema,
  configuracionSchema,
  preparacionSchema,
  estadoCobroSchema,
  fechaLarga,
  pesos,
  renovacionSchema,
  type Configuracion,
  type EstadoCobro,
} from './esquemas';
import { FormularioPago } from './formulario-pago';
import { HistorialPagos } from './historial-pagos';
import { nombreDeMarca } from './marca-franquicia';
import { ResumenPlan } from './resumen-plan';

declare global {
  interface Window {
    PagoSim?: {
      setPublicKey(key: string): void;
      token: {
        create(
          form: HTMLFormElement,
          callback: (error: unknown, token?: string | { id?: string }) => void,
        ): void;
      };
    };
  }
}

function TarjetaGuardada({
  config,
  ocupado,
  onCambiar,
}: {
  config: Configuracion;
  ocupado: boolean;
  onCambiar: (activar: boolean) => void;
}) {
  return (
    <div className="grid gap-2 rounded-lg border border-border bg-card p-4 text-sm md:p-5">
      {config.tarjeta && (
        <p>
          Tarjeta guardada:{' '}
          <strong>
            {config.tarjeta.marca ? nombreDeMarca(config.tarjeta.marca) : 'Tarjeta'}
            {config.tarjeta.ultimosCuatro && ` terminada en ${config.tarjeta.ultimosCuatro}`}
          </strong>
          {config.tarjeta.vence && `, vence ${mesCorto(config.tarjeta.vence)}`}.
        </p>
      )}
      {config.renovacionAuto && config.proximaFechaCobro ? (
        <p>
          Próximo cobro automático: <strong>{fechaLarga(config.proximaFechaCobro)}</strong>.
          {config.periodoPagadoHasta && config.proximaFechaCobro < config.periodoPagadoHasta && (
            <span className="block text-muted-foreground">
              Cobramos antes de que venza tu mes, el {fechaLarga(config.periodoPagadoHasta)}, y no
              pierdes esos días.
            </span>
          )}
        </p>
      ) : (
        <p>
          {config.renovacionAuto
            ? 'No hay un próximo cobro programado.'
            : 'La renovación automática está cancelada; no habrá nuevos cobros automáticos.'}
        </p>
      )}
      <Button
        className="mt-1 justify-self-start"
        variant="outline"
        disabled={ocupado}
        onClick={() => onCambiar(!config.renovacionAuto)}
      >
        {config.renovacionAuto
          ? 'Cancelar renovación automática'
          : 'Reactivar renovación automática'}
      </Button>
    </div>
  );
}

/** De AAAA-MM a MM/AA, como en el plástico. */
const mesCorto = (vence: string) => `${vence.slice(5)}/${vence.slice(2, 4)}`;

/** Lee y revisa los datos con las mismas reglas de la API. */
function leerPagador(formulario: HTMLFormElement) {
  const { direccion, departamento, ciudad, celular, telefono, ...datos } = Object.fromEntries(
    new FormData(formulario),
  );
  return datosPagador.safeParse({
    ...datos,
    contacto: { direccion, departamento, ciudad, celular, telefono: telefono || null },
  });
}

function ResultadoCobro({
  cobro,
  ocupado,
  onConsultar,
  onReintentar,
}: {
  cobro: EstadoCobro;
  ocupado: boolean;
  onConsultar: () => void;
  onReintentar: () => void;
}) {
  if (cobro.estado === 'PENDIENTE') {
    return (
      <div className="grid gap-3">
        <section
          aria-labelledby="pago-en-confirmacion"
          className="grid gap-3 rounded-lg border p-4 text-sm"
        >
          <h2 id="pago-en-confirmacion" className="font-heading text-xl font-medium">
            Tu pago está en confirmación
          </h2>
          <p>
            Enviamos tu pago de {pesos(cobro.valorCop)} a PagoSim, que todavía no lo aprueba. No
            tienes que hacer nada más; puedes cerrar esta página.
          </p>
          <ul className="grid list-disc gap-1.5 pl-5">
            <li>Si se aprueba, tu suscripción se activa sola.</li>
            <li>
              Te enviaremos un correo con el resultado, al correo del administrador del taller.
            </li>
            <li>No envíes otro pago: podrían cobrarte dos veces.</li>
          </ul>
          <p className="wrap-anywhere text-muted-foreground">
            Factura {cobro.bill}. Tenla a mano si nos escribes.
          </p>
        </section>
        <Button onClick={onConsultar} disabled={ocupado}>
          {ocupado ? 'Consultando…' : 'Consultar estado del pago'}
        </Button>
      </div>
    );
  }
  if (cobro.estado === 'APROBADO') {
    return (
      <p className="rounded-lg border border-green-600/30 bg-green-600/10 p-4 text-sm">
        Suscripción activa. Factura {cobro.bill}; cobertura hasta{' '}
        {new Date(cobro.periodoFin).toLocaleDateString('es-CO')}.
      </p>
    );
  }
  return (
    <div className="grid gap-3">
      <p className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm">
        El cobro quedó {cobro.estado.toLowerCase()}. No repitas el pago enseguida: varios intentos
        seguidos pueden hacer que el banco bloquee la tarjeta.
      </p>
      <Button variant="outline" onClick={onReintentar}>
        Intentar de nuevo
      </Button>
    </div>
  );
}

export function PanelSuscripcion() {
  const { estado, api } = useSesion();
  const [config, setConfig] = useState<Configuracion | null>(null);
  const [cargandoConfig, setCargandoConfig] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');
  const [cobro, setCobro] = useState<EstadoCobro | null>(null);
  const [checkoutAbierto, setCheckoutAbierto] = useState(false);

  async function cargarConfig(): Promise<Configuracion | null> {
    setCargandoConfig(true);
    try {
      const nueva = await api('/cobros/configuracion', configuracionSchema);
      setConfig(nueva);
      if (nueva.pagoEnCurso) setCobro(nueva.pagoEnCurso);
      if (nueva.llavePublica) window.PagoSim?.setPublicKey(nueva.llavePublica);
      return nueva;
    } catch {
      setError('Solo la persona administradora del taller puede ver la suscripción.');
      return null;
    } finally {
      setCargandoConfig(false);
    }
  }

  useEffect(() => {
    if (
      estado.tipo === 'activa' &&
      estado.sesion.usuario.rol === 'ADMIN' &&
      !config &&
      !cargandoConfig
    )
      void Promise.resolve().then(cargarConfig);
    // La carga automática depende del estado de sesión; config/cargando evitan repetir la petición.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado]);

  /** Tras un error el pago pudo entrar: con otra cobertura se cierra el formulario. */
  async function revisarTrasError(e: unknown) {
    const nueva = await cargarConfig();
    if (nueva && nueva.coberturaHasta !== config?.coberturaHasta) {
      setCheckoutAbierto(false);
      setError('');
      setMensaje('El pago ya quedó registrado. Revisa la cobertura y el historial.');
      return;
    }
    setError(e instanceof Error ? e.message : 'No se pudo completar el pago.');
  }

  async function enviar(pagador: DatosPagador, tokenTarjeta: string, tarjeta?: TarjetaVisible) {
    const respuesta = await api('/cobros/checkout', checkoutSchema, {
      metodo: 'POST',
      cuerpo: {
        tokenTarjeta,
        ...pagador,
        tarjeta,
        aceptaRenovacion: true,
        coberturaHasta: config?.coberturaHasta ?? null,
      },
    });
    setCobro({ ...respuesta, periodoFin: respuesta.periodoFin ?? new Date() });
    setMensaje(
      respuesta.estado === 'APROBADO'
        ? `Pago aprobado. ${respuesta.plan}: ${pesos(respuesta.valorCop)}. La suscripción está activa.`
        : '',
    );
  }

  async function consultarEstado() {
    if (!cobro) return;
    setOcupado(true);
    setError('');
    try {
      const estadoActual = await api(
        `/cobros/estado/${encodeURIComponent(cobro.bill)}`,
        estadoCobroSchema,
      );
      setCobro(estadoActual);
      if (estadoActual.estado === 'APROBADO') {
        setMensaje(
          `Pago aprobado. La suscripción está activa hasta ${new Date(estadoActual.periodoFin).toLocaleDateString('es-CO')}.`,
        );
      } else if (estadoActual.estado === 'PENDIENTE') {
        setMensaje(
          'PagoSim todavía no responde. Tu suscripción se activa sola cuando apruebe el pago.',
        );
      } else {
        setMensaje('PagoSim no aprobó el cobro.');
        anotarRechazo(window.localStorage, Date.now());
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo consultar el pago.');
    } finally {
      setOcupado(false);
    }
  }

  async function cambiarRenovacion(activar: boolean) {
    setOcupado(true);
    setError('');
    try {
      const actualizada = await api(
        activar ? '/cobros/activar-renovacion' : '/cobros/cancelar-renovacion',
        renovacionSchema,
        { metodo: 'POST' },
      );
      setConfig((actual) =>
        actual ? { ...actual, renovacionAuto: actualizada.renovacionAuto } : actual,
      );
      setMensaje(
        activar
          ? 'Renovación automática activada para el siguiente vencimiento.'
          : 'Renovación automática cancelada. La cobertura pagada actual se mantiene.',
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cambiar la renovación automática.');
    } finally {
      setOcupado(false);
    }
  }

  /** Enviar la tarjeta ya cuenta como intento en el banco: lo que impida cobrar se revisa antes. */
  async function sePuedeCobrar(): Promise<boolean> {
    const espera = minutosDeEspera(window.localStorage, Date.now());
    if (espera) {
      setError(
        `Espera ${espera} min antes de intentar otra vez. Varios intentos seguidos pueden hacer que el banco bloquee la tarjeta.`,
      );
      return false;
    }
    const nueva = await cargarConfig();
    if (!nueva) {
      setError('No pudimos revisar tu suscripción, así que no enviamos la tarjeta. Intenta luego.');
      return false;
    }
    if (nueva.pagoEnCurso) {
      setMensaje('Ya hay un pago en curso. No enviamos la tarjeta otra vez.');
      return false;
    }
    if (nueva.coberturaHasta !== config?.coberturaHasta || nueva.valorCop !== config?.valorCop) {
      setError('El valor o la cobertura cambiaron. Revísalos y vuelve a pagar.');
      return false;
    }
    try {
      await api('/cobros/preparar', preparacionSchema, { metodo: 'POST' });
    } catch {
      setError(
        'No hay conexión con PagoSim en este momento, así que no enviamos la tarjeta. Intenta en unos minutos.',
      );
      return false;
    }
    return true;
  }

  async function pagar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError('');
    setMensaje('');
    setCobro(null);
    const formulario = evento.currentTarget;
    const pagador = leerPagador(formulario);
    if (!pagador.success) {
      setError(pagador.error.issues[0]?.message ?? 'Revisa los datos de quien paga.');
      return;
    }
    setOcupado(true);
    if (config?.proveedor === 'off') {
      if (process.env.NODE_ENV === 'production') {
        setError('La pasarela de pago no está habilitada.');
        setOcupado(false);
        return;
      }
      void enviar(pagador.data, 'simulacion-local')
        .catch((e: unknown) => {
          setError(e instanceof Error ? e.message : 'No se pudo simular el pago.');
        })
        .finally(() => setOcupado(false));
      return;
    }
    const sdk = window.PagoSim;
    if (!sdk || !config?.llavePublica) {
      setError(
        'No se pudo cargar la tokenización segura de PagoSim. Recarga la página e intenta de nuevo.',
      );
      setOcupado(false);
      return;
    }
    sdk.setPublicKey(config.llavePublica);
    try {
      asegurarSesionTokenizacionPagoSim(window.localStorage, () => window.crypto.randomUUID());
    } catch {
      setError(
        'No se pudo inicializar la sesión segura de PagoSim. Revisa el almacenamiento del navegador e intenta de nuevo.',
      );
      setOcupado(false);
      return;
    }
    if (!(await sePuedeCobrar())) {
      setOcupado(false);
      return;
    }
    const campo = (nombre: string) =>
      formulario.querySelector<HTMLInputElement>(`[data-pagosim="card[${nombre}]"]`)?.value ?? '';
    const tarjeta = tarjetaVisibleDe(campo('number'), campo('exp_month'), campo('exp_year'));
    let respondido = false;
    sdk.token.create(formulario, (fallo, token) => {
      if (respondido) return;
      respondido = true;
      const valor = typeof token === 'string' ? token : token?.id;
      if (fallo || !valor) {
        const rechazo = leerRechazoTarjeta(fallo);
        registrarTarjetaRechazada(rechazo.motivo);
        // Un texto suelto es un campo mal escrito: el SDK no llegó a enviar la tarjeta.
        if (typeof fallo !== 'string') anotarRechazo(window.localStorage, Date.now());
        setError(rechazo.mensaje);
        setOcupado(false);
        return;
      }
      void enviar(pagador.data, valor, tarjeta)
        .catch((e: unknown) => {
          anotarRechazo(window.localStorage, Date.now());
          return revisarTrasError(e);
        })
        .finally(() => setOcupado(false));
    });
  }

  function accionDePago(datos: Configuracion) {
    if (cobro) {
      return (
        <ResultadoCobro
          cobro={cobro}
          ocupado={ocupado}
          onConsultar={() => void consultarEstado()}
          onReintentar={() => {
            setCobro(null);
            setMensaje('');
          }}
        />
      );
    }
    if (!checkoutAbierto) {
      return (
        <Button onClick={() => setCheckoutAbierto(true)}>
          {datos.periodoPagadoHasta
            ? 'Actualizar tarjeta y pagar el siguiente mes'
            : 'Continuar al pago'}
        </Button>
      );
    }
    return (
      <FormularioPago config={datos} ocupado={ocupado} onEnviar={(evento) => void pagar(evento)} />
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 md:gap-6">
      <Script src="/emuladores/pagosim.js" strategy="afterInteractive" />
      <div>
        <h1 className="font-heading text-3xl font-bold">Suscripción</h1>
        <p className="mt-1 text-muted-foreground">
          Consulta el valor, la cobertura y la fecha del siguiente cobro antes de pagar.
        </p>
      </div>
      {!config ? (
        <Button
          className="justify-self-start"
          onClick={() => void cargarConfig()}
          disabled={cargandoConfig || estado.tipo === 'cargando'}
        >
          {cargandoConfig ? 'Cargando suscripción…' : 'Actualizar información'}
        </Button>
      ) : (
        <>
          <ResumenPlan config={config} />
          {config.prueba && config.proveedor === 'pagosim' && (
            <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
              Entorno de pruebas: usa una tarjeta de prueba de PagoSim. No se hará un cobro real.
            </p>
          )}
          {config.tienePerfil && config.periodoPagadoHasta && !cobro && (
            <TarjetaGuardada
              config={config}
              ocupado={ocupado}
              onCambiar={(activar) => void cambiarRenovacion(activar)}
            />
          )}
          {(!config.exentoCobro || cobro) && (
            <div className="grid gap-3">{accionDePago(config)}</div>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {mensaje && (
        <p role="status" className="text-sm text-green-700">
          {mensaje}
        </p>
      )}
      {config && <HistorialPagos />}
      <p className="text-xs text-muted-foreground">
        El número completo y el CVC van directo a PagoSim: TallerLab no los recibe. Guardamos
        cifrada la autorización para cobrar y, para que reconozcas tu tarjeta, su marca, los últimos
        cuatro dígitos y el vencimiento.
      </p>
    </div>
  );
}
