'use client';

import Script from 'next/script';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { asegurarSesionTokenizacionPagoSim } from '@/lib/pagosim';
import { useSesion } from '@/lib/sesion';
import {
  checkoutSchema,
  configuracionSchema,
  estadoCobroSchema,
  fechaLarga,
  pesos,
  renovacionSchema,
  type Configuracion,
  type EstadoCobro,
} from './esquemas';
import { FormularioPago } from './formulario-pago';
import { HistorialPagos } from './historial-pagos';
import { ResumenPlan } from './resumen-plan';

declare global {
  interface Window {
    PagoSim?: {
      setPublicKey(key: string): void;
      token: {
        create(
          form: HTMLFormElement,
          callback: (
            error: { data?: { description?: string } } | null,
            token?: string | { id?: string },
          ) => void,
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
          Tarjeta guardada: {config.tarjeta.marca ?? 'Tarjeta'} terminada en{' '}
          {config.tarjeta.ultimosCuatro ?? '••••'}.
        </p>
      )}
      {config.renovacionAuto && config.proximaFechaCobro ? (
        <p>
          Próximo cobro automático previsto: <strong>{fechaLarga(config.proximaFechaCobro)}</strong>
          .
        </p>
      ) : (
        <p>La renovación automática está cancelada; no habrá nuevos cobros automáticos.</p>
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
        <p className="rounded-lg border p-4 text-sm">
          Factura <strong>{cobro.bill}</strong> · {pesos(cobro.valorCop)} · Estado pendiente
        </p>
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
        El cobro quedó {cobro.estado.toLowerCase()}. Puedes intentar con otra tarjeta.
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

  async function cargarConfig() {
    setCargandoConfig(true);
    try {
      const nueva = await api('/cobros/configuracion', configuracionSchema);
      setConfig(nueva);
      if (nueva.llavePublica) window.PagoSim?.setPublicKey(nueva.llavePublica);
    } catch {
      setError('Solo la persona administradora del taller puede ver la suscripción.');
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

  async function enviar(formulario: HTMLFormElement, tokenTarjeta: string) {
    const datos = new FormData(formulario);
    const respuesta = await api('/cobros/checkout', checkoutSchema, {
      metodo: 'POST',
      cuerpo: {
        tokenTarjeta,
        nombre: datos.get('nombre'),
        apellido: datos.get('apellido'),
        email: datos.get('email'),
        tipoDocumento: datos.get('tipoDocumento'),
        documento: datos.get('documento'),
        aceptaRenovacion: datos.get('aceptaRenovacion') === 'on',
      },
    });
    setCobro({ ...respuesta, periodoFin: respuesta.periodoFin ?? new Date() });
    setMensaje(
      respuesta.estado === 'APROBADO'
        ? `Pago aprobado. ${respuesta.plan}: ${pesos(respuesta.valorCop)}. La suscripción está activa.`
        : `PagoSim está confirmando el pago de ${respuesta.bill}. No envíes otro pago.`,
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
          'PagoSim aún confirma el pago. No vuelvas a intentarlo; puedes consultar de nuevo en un momento.',
        );
      } else {
        setMensaje('PagoSim no aprobó el cobro. Puedes intentar con otra tarjeta.');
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

  function pagar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setError('');
    setMensaje('');
    setCobro(null);
    const formulario = evento.currentTarget;
    setOcupado(true);
    if (config?.proveedor === 'off') {
      if (process.env.NODE_ENV === 'production') {
        setError('La pasarela de pago no está habilitada.');
        setOcupado(false);
        return;
      }
      void enviar(formulario, 'simulacion-local')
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
    sdk.token.create(formulario, (fallo, token) => {
      const valor = typeof token === 'string' ? token : token?.id;
      if (fallo || !valor) {
        setError(
          fallo?.data?.description ?? 'PagoSim no pudo validar la tarjeta. Revisa los datos.',
        );
        setOcupado(false);
        return;
      }
      void enviar(formulario, valor)
        .catch((e: unknown) => {
          setError(e instanceof Error ? e.message : 'No se pudo completar el pago.');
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
          {datos.tienePerfil ? 'Actualizar tarjeta y pagar el siguiente mes' : 'Continuar al pago'}
        </Button>
      );
    }
    return <FormularioPago config={datos} ocupado={ocupado} onEnviar={pagar} />;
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
          {config.tienePerfil && !cobro && (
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
        Los datos completos de tarjeta se envían directamente a PagoSim para tokenización. TallerLab
        recibe y cifra únicamente el token.
      </p>
    </div>
  );
}
