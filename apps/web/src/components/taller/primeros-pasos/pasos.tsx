'use client';

import {
  bahia,
  type ConfiguracionTaller,
  configuracionTaller,
  enlaceMoto,
  fichaClienteTaller,
  paqueteServicio,
  type PrimerosPasos,
  primerosPasos,
  puedeRecibirReservas,
} from '@tallerlab/contracts';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { textoError } from '@/components/configuracion/campo';
import { enlaceWhatsapp, normalizarCelular } from '@/lib/celular';
import { HORARIO_SUGERIDO, leerPesos, serviciosIniciales } from '@/lib/primeros-pasos';
import { useSesion } from '@/lib/sesion';
import { nombreParaMostrar, useTaller } from '@/lib/taller';
import { ACCION, CAMPO, ErrorPaso, SECUNDARIA, Tarjeta } from './tarjeta';

interface PasoProps {
  /** Botón "Ahora no", o nada si es el único pendiente. */
  readonly luego: React.ReactNode;
}

/** Guarda una sola vez aunque se toque dos veces, y deja el error a la vista. */
function useGuardar() {
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const enCurso = useRef(false);
  async function guardar(accion: () => Promise<void>) {
    if (enCurso.current) return;
    enCurso.current = true;
    setGuardando(true);
    setError(null);
    try {
      await accion();
    } catch (e) {
      setError(textoError(e));
    } finally {
      enCurso.current = false;
      setGuardando(false);
    }
  }
  return { error, guardando, guardar };
}

export function PasoVehiculo({ luego }: PasoProps) {
  const soloCarros = useTaller()?.vehiculos === 'CARROS';
  return (
    <Tarjeta
      titulo={
        soloCarros ? '¿Tienes un carro en el taller ahora?' : '¿Tienes una moto en el taller ahora?'
      }
      texto="Placa, lo que dice el cliente y su firma. No hay que configurar nada antes."
    >
      <Link href="/taller/recepcion" className={ACCION}>
        {soloCarros ? 'Recibir mi primer carro' : 'Recibir mi primera moto'}
      </Link>
      {luego}
    </Tarjeta>
  );
}

export interface EnlaceListo {
  readonly placa: string;
  readonly url: string;
}

export function PasoEnlace({
  luego,
  vehiculo,
  alGenerar,
}: PasoProps & {
  readonly vehiculo: PrimerosPasos['vehiculo'];
  readonly alGenerar: (enlace: EnlaceListo) => void;
}) {
  const { api } = useSesion();
  const taller = nombreParaMostrar(useTaller());
  const { error, guardando, guardar } = useGuardar();
  const [cliente, setCliente] = useState<{ readonly telefono: string | null } | null>(null);
  const clienteId = vehiculo?.clienteId;

  useEffect(() => {
    if (!clienteId) return;
    let vigente = true;
    api(`/clientes/${clienteId}`, fichaClienteTaller).then(
      ({ telefono }) => vigente && setCliente({ telefono }),
      () => vigente && setCliente({ telefono: null }),
    );
    return () => {
      vigente = false;
    };
  }, [api, clienteId]);

  if (!vehiculo)
    return (
      <Tarjeta
        titulo="Mándale el enlace al cliente"
        texto="Cuando recibas un vehículo, desde aquí le envías a su dueño el enlace para ver cómo va y aprobar los repuestos con foto."
      >
        <Link href="/taller/recepcion" className={ACCION}>
          Recibir un vehículo
        </Link>
        {luego}
      </Tarjeta>
    );

  const { motoId, placa } = vehiculo;
  const telefono = cliente?.telefono ?? null;

  function enviar() {
    // La ventana se abre con el toque: después de esperar a la API el navegador la bloquea.
    const ventana = telefono ? window.open('', '_blank') : null;
    void guardar(async () => {
      try {
        const { token } = await api(`/motos/${motoId}/enlace`, enlaceMoto, { metodo: 'POST' });
        const url = `${window.location.origin}/m/${token}`;
        alGenerar({ placa, url });
        if (!ventana || !telefono) return;
        ventana.opener = null;
        ventana.location.href = enlaceWhatsapp(
          telefono,
          `Hola, aquí puedes ver cómo va tu vehículo ${placa} en ${taller}: ${url}`,
        );
      } catch (e) {
        ventana?.close();
        throw e;
      }
    });
  }

  return (
    <Tarjeta
      titulo="Mándale el enlace al cliente"
      texto={`El dueño de ${placa} ve cómo va su vehículo y aprueba los repuestos con foto, sin crear cuenta.`}
    >
      <button type="button" className={ACCION} disabled={guardando || !cliente} onClick={enviar}>
        {cliente && !telefono ? 'Crear el enlace' : 'Enviar por WhatsApp'}
      </button>
      <ErrorPaso texto={error} />
      {luego}
    </Tarjeta>
  );
}

export function PasoHorario({ luego }: PasoProps) {
  const { api } = useSesion();
  const { error, guardando, guardar } = useGuardar();
  const [configuracion, setConfiguracion] = useState<ConfiguracionTaller | null>(null);
  const [falla, setFalla] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    api('/configuracion', configuracionTaller).then(
      (c) => vigente && setConfiguracion(c),
      (e: unknown) => vigente && setFalla(textoError(e)),
    );
    return () => {
      vigente = false;
    };
  }, [api]);

  // Con un horario ya guardado solo falta el puesto: no se toca lo que el taller escribió.
  const conHorario = puedeRecibirReservas(configuracion?.horario ?? null, 1);

  function confirmar(formulario: FormData) {
    const whatsapp = normalizarCelular(String(formulario.get('whatsapp') ?? ''));
    void guardar(async () => {
      const cambios = {
        ...(conHorario ? {} : { horario: HORARIO_SUGERIDO }),
        ...(whatsapp ? { whatsapp } : {}),
      };
      if (Object.keys(cambios).length > 0)
        await api('/configuracion', configuracionTaller, { metodo: 'PATCH', cuerpo: cambios });
      const puestos = await api('/bahias', z.array(bahia));
      if (puestos.some((b) => b.activa)) return;
      const [apagado] = puestos;
      await (apagado
        ? api(`/bahias/${apagado.id}`, bahia, { metodo: 'PATCH', cuerpo: { activa: true } })
        : api('/bahias', bahia, { metodo: 'POST', cuerpo: { nombre: 'Puesto 1' } }));
    });
  }

  return (
    <Tarjeta
      titulo={
        conHorario
          ? 'Falta un puesto de trabajo'
          : '¿Atiendes de lunes a viernes de 8 a 6 y el sábado de 8 a 1?'
      }
      texto={
        conHorario
          ? 'Cada puesto atiende un vehículo a la vez. Te dejamos uno para que tus clientes puedan reservar.'
          : 'Te dejamos ese horario y un puesto de trabajo para que tus clientes puedan reservar.'
      }
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          confirmar(new FormData(e.currentTarget));
        }}
      >
        {configuracion && !configuracion.whatsapp && (
          <label className="flex flex-col gap-1.5 font-medium">
            WhatsApp del taller
            <input
              name="whatsapp"
              type="tel"
              inputMode="tel"
              autoComplete="tel-national"
              required
              placeholder="Ej.: 300 123 4567"
              className={CAMPO}
            />
          </label>
        )}
        <button type="submit" className={ACCION} disabled={guardando || !configuracion}>
          {conHorario ? 'Crear mi puesto' : 'Sí, así está bien'}
        </button>
      </form>
      <ErrorPaso texto={error ?? falla} />
      <Link href="/taller/configuracion/horario" className={SECUNDARIA}>
        Tengo otro horario
      </Link>
      {luego}
    </Tarjeta>
  );
}

export function PasoServicios({ luego }: PasoProps) {
  const { api } = useSesion();
  const servicios = serviciosIniciales(useTaller()?.vehiculos ?? 'MOTOS');
  const { error, guardando, guardar } = useGuardar();

  function crear(formulario: FormData) {
    void guardar(async () => {
      const nuevos = servicios.flatMap((s) => {
        const precioManoObra = leerPesos(String(formulario.get(s.nombre) ?? ''));
        return precioManoObra ? [{ ...s, precioManoObra }] : [];
      });
      if (nuevos.length === 0) throw new Error('Escribe el precio de al menos un servicio.');
      // Si el intento anterior quedó a medias, los que ya existen no se repiten.
      const existentes = await api('/paquetes', z.array(paqueteServicio));
      const nombres = new Set(existentes.map((p) => p.nombre));
      await Promise.all(
        nuevos
          .filter((s) => !nombres.has(s.nombre))
          .map((cuerpo) => api('/paquetes', paqueteServicio, { metodo: 'POST', cuerpo })),
      );
    });
  }

  return (
    <Tarjeta
      titulo="Ponle precio a tus servicios"
      texto="Solo la mano de obra. Deja vacío lo que no haces."
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          crear(new FormData(e.currentTarget));
        }}
      >
        {servicios.map((s) => (
          <label key={s.nombre} className="grid grid-cols-[1fr_9rem] items-center gap-3 text-lg">
            {s.nombre}
            <input
              name={s.nombre}
              inputMode="numeric"
              placeholder="$ 0"
              maxLength={12}
              className={`${CAMPO} text-right tabular-nums`}
            />
          </label>
        ))}
        <button type="submit" className={ACCION} disabled={guardando}>
          Guardar precios
        </button>
      </form>
      <ErrorPaso texto={error} />
      <Link href="/taller/configuracion/paquetes" className={SECUNDARIA}>
        Escribir otros servicios
      </Link>
      {luego}
    </Tarjeta>
  );
}

export function PasoPago({ luego }: PasoProps) {
  const { api } = useSesion();
  const { error, guardando, guardar } = useGuardar();

  function subir(archivo: File) {
    const cuerpo = new FormData();
    cuerpo.append('qr', archivo);
    void guardar(async () => {
      await api('/configuracion/qr', configuracionTaller, { metodo: 'PUT', cuerpo });
    });
  }

  return (
    <Tarjeta
      titulo="¿Cómo te pagan?"
      texto="Sube la foto de tu QR de Bre-B y tus clientes pagan desde el celular."
    >
      <label
        className={`${ACCION} has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-sidebar-ring`}
      >
        {guardando ? 'Subiendo…' : 'Subir mi QR'}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          disabled={guardando}
          onChange={(e) => {
            const archivo = e.target.files?.[0];
            if (archivo) subir(archivo);
            e.target.value = '';
          }}
        />
      </label>
      <ErrorPaso texto={error} />
      <Link href="/taller/configuracion/pagos" className={SECUNDARIA}>
        Escribir mi llave Bre-B
      </Link>
      {luego}
    </Tarjeta>
  );
}

export function PasoEquipo() {
  const { api } = useSesion();
  const { error, guardando, guardar } = useGuardar();
  return (
    <Tarjeta
      titulo="¿Trabajas con alguien más?"
      texto="Escribe su nombre y correo. A cada persona le llega un enlace para entrar."
    >
      <Link href="/taller/configuracion/personal" className={ACCION}>
        Invitar a mi equipo
      </Link>
      <ErrorPaso texto={error} />
      <button
        type="button"
        className={SECUNDARIA}
        disabled={guardando}
        onClick={() =>
          void guardar(async () => {
            await api('/configuracion/primeros-pasos/omitir', primerosPasos, {
              metodo: 'POST',
              cuerpo: { pasos: ['EQUIPO'] },
            });
          })
        }
      >
        Trabajo solo
      </button>
    </Tarjeta>
  );
}
