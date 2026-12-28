'use client';

import {
  type Cupo,
  type Moto,
  moto,
  type OrigenReserva,
  type PaqueteServicio,
  perfilCliente,
  type Reserva,
  reserva,
} from '@tallerlab/contracts';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { fechaDe, formatoDia, formatoHora, hoyColombia, sumarDias } from '@/lib/fechas';
import { guardarPendiente, olvidarPendiente } from '@/lib/reserva-pendiente';
import { useSesion } from '@/lib/sesion';
import { useTaller } from '@/lib/taller';
import { RegistrarMoto } from './registrar-moto';
import { ReservarInvitado } from './reservar-invitado';

interface Props {
  /** null: revisión, sin paquete. */
  readonly paquete: PaqueteServicio | null;
  /** Lo que el cliente escribió de la moto, solo en revisión. */
  readonly motivo: string;
  readonly fecha: string;
  readonly cupo: Cupo;
  /** La moto que venía en el enlace de "Mi moto", si la hay. */
  readonly motoInicial: string | null;
  readonly origen: OrigenReserva;
  readonly alFallar: (mensaje: string) => void;
}

/** Días hacia adelante en que se buscan citas pendientes de la moto. */
const VENTANA_PENDIENTES = 90;

/** Igual que el contrato de clientes: celular colombiano, con o sin +57. */
const CELULAR = /^(\+57)?3\d{9}$/;

/** Caja fija de abajo: con la hora escogida, pide entrar (si hace falta), la moto y confirma. */
export function ConfirmarReserva({
  paquete,
  motivo,
  fecha,
  cupo,
  motoInicial,
  origen,
  alFallar,
}: Props) {
  const taller = useTaller();
  const { api, estado } = useSesion();
  const router = useRouter();
  const esCliente = estado.tipo === 'activa' && estado.sesion.usuario.rol === 'CLIENTE';
  const [motos, setMotos] = useState<readonly Moto[] | null>(null);
  const [motoId, setMotoId] = useState(motoInicial);
  /** null: el perfil no tiene celular y hay que pedirlo. undefined: cargando. */
  const [celularGuardado, setCelularGuardado] = useState<string | null | undefined>(undefined);
  const [celular, setCelular] = useState('');
  const [kmDiario, setKmDiario] = useState('');
  const [aviso, setAviso] = useState<string | null>(null);
  const pideCelular = celularGuardado === null;
  const [pendientes, setPendientes] = useState<readonly Reserva[]>([]);
  const [comoInvitado, setComoInvitado] = useState(false);

  useEffect(() => {
    if (!esCliente) return;
    const hoy = hoyColombia();
    // Si falla, la API igual frena una segunda reserva de la misma moto.
    api(
      `/reservas?desde=${hoy}&hasta=${sumarDias(hoy, VENTANA_PENDIENTES)}`,
      z.array(reserva),
    ).then(
      (lista) => setPendientes(lista.filter((r) => r.estado === 'ACTIVA')),
      () => undefined,
    );
  }, [api, esCliente]);
  /** La cita que esta moto ya tiene pendiente, para no apartar dos por olvido. */
  const yaTiene = pendientes.find((r) => r.motoId === motoId);

  async function mover(r: Reserva) {
    try {
      await api(`/reservas/${r.id}`, z.unknown(), {
        metodo: 'PATCH',
        cuerpo: { inicio: cupo.inicio },
      });
      olvidarPendiente();
      router.replace('/mi-moto');
    } catch (e) {
      alFallar(e instanceof Error ? e.message : 'No se pudo mover la cita');
    }
  }

  useEffect(() => {
    if (!esCliente) return;
    // Si falla, no se pide: la reserva no depende del celular.
    api('/clientes/yo', perfilCliente).then(
      (p) => setCelularGuardado(p.telefono),
      () => setCelularGuardado(''),
    );
  }, [api, esCliente]);

  useEffect(() => {
    if (!esCliente) return;
    api('/motos', z.array(moto)).then(
      (lista) => {
        setMotos(lista);
        setMotoId((actual) => actual ?? (lista.length === 1 ? lista[0]!.id : null));
      },
      () => alFallar('No se pudieron cargar tus vehículos.'),
    );
  }, [api, esCliente, alFallar]);

  const pendiente = {
    paqueteId: paquete?.id ?? null,
    fecha,
    inicio: cupo.inicio,
    origen,
    ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
  };

  async function confirmar(id = motoId) {
    if (!id) return;
    try {
      if (pideCelular) {
        if (!CELULAR.test(celular.replace(/[\s()-]/g, ''))) {
          setAviso('Escribe tu celular: 10 dígitos, empieza por 3.');
          return;
        }
        try {
          await api('/clientes/yo', perfilCliente, {
            metodo: 'PATCH',
            cuerpo: { telefono: celular.trim() },
          });
        } catch (e) {
          // La caja queda abierta para corregir el número.
          setAviso(e instanceof Error ? e.message : 'No se pudo guardar el celular');
          return;
        }
        setCelularGuardado(celular.trim());
      }
      setAviso(null);
      if (kmDiario.trim()) {
        const valor = Number(kmDiario);
        if (!Number.isFinite(valor) || valor <= 0 || valor > 2000) {
          setAviso('Escribe un promedio entre 1 y 2.000 km diarios, o déjalo vacío.');
          return;
        }
        await api(`/motos/${id}`, moto, { metodo: 'PATCH', cuerpo: { kmDiario: valor } });
      }
      await api('/reservas', z.object({ id: z.string() }), {
        metodo: 'POST',
        cuerpo: {
          motoId: id,
          inicio: cupo.inicio,
          origen,
          ...(paquete ? { paqueteId: paquete.id } : {}),
          ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
        },
      });
      olvidarPendiente();
      router.replace('/mi-moto');
    } catch (e) {
      alFallar(e instanceof Error ? e.message : 'No se pudo reservar');
    }
  }

  if (estado.tipo === 'anonimo' && comoInvitado) {
    return (
      <ReservarInvitado
        key={cupo.inicio}
        paquete={paquete}
        motivo={motivo}
        cupo={cupo}
        origen={origen}
        alVolver={() => setComoInvitado(false)}
      />
    );
  }

  return (
    <div className="sticky bottom-4 flex flex-col gap-3 rounded-xl bg-grafito p-4 text-white">
      <p>
        {paquete?.nombre ?? 'Revisión'},{' '}
        <span className="first-letter:uppercase">{formatoDia(fecha)}</span> a las{' '}
        {formatoHora(cupo.inicio)}
        {taller && ` en ${taller.nombre}`}
      </p>
      {estado.tipo === 'anonimo' && (
        <>
          <p className="text-sm text-white/80">
            Puedes reservar sin cuenta o entrar con tu correo. En los dos casos usamos tus datos
            para coordinar la cita, identificar tu vehículo y mantenerte al tanto del servicio; no
            los vendemos ni los usamos para publicidad de terceros.
          </p>
          <Link href="/privacidad" className="text-sm underline">
            Consulta quién trata tus datos y cómo ejercer tus derechos
          </Link>
          <Button size="lg" onClick={() => setComoInvitado(true)}>
            Reservar como invitado
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="text-foreground"
            onClick={() => {
              guardarPendiente(pendiente);
              router.push('/ingresar');
            }}
          >
            Entrar y reservar
          </Button>
          <Link
            href="/registro"
            onClick={() => guardarPendiente(pendiente)}
            className="text-center text-sm underline"
          >
            Es mi primera vez: crear cuenta
          </Link>
        </>
      )}
      {estado.tipo === 'activa' && !esCliente && (
        <p className="text-sm text-white/80">
          Estás con una cuenta del taller. Sal desde el menú del taller para reservar como cliente.
        </p>
      )}
      {pideCelular && (
        <div className="flex flex-col gap-2 text-sm">
          <label className="flex flex-col gap-1">
            Tu celular <span className="text-white/70">(necesario para coordinar tu servicio)</span>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={celular}
              onChange={(e) => setCelular(e.target.value)}
              placeholder="300 123 4567"
              className="rounded-md bg-white px-3 py-2 text-foreground"
            />
          </label>
          <p className="text-white/70">
            El taller lo usará para contactarte por esta reserva y avisarte del avance. Puedes leer
            los detalles en la{' '}
            <Link href="/privacidad" className="underline">
              política de tratamiento de datos
            </Link>
            .
          </p>
        </div>
      )}
      {esCliente && !yaTiene && (
        <label className="flex flex-col gap-1 text-sm">
          ¿Cuántos km andas al día? (opcional)
          <input
            type="number"
            min="1"
            max="2000"
            step="1"
            value={kmDiario}
            onChange={(e) => setKmDiario(e.target.value)}
            className="rounded-md bg-white px-3 py-2 text-foreground"
          />
          <span className="text-white/80">
            Se guarda para estimar tu próximo mantenimiento. Si hay dos visitas al taller usamos el
            promedio medido entre ellas.
          </span>
        </label>
      )}
      {aviso && (
        <p role="alert" className="text-sm text-amber-200">
          {aviso}
        </p>
      )}
      {esCliente && motos?.length === 0 && (
        <>
          <p className="text-sm text-white/80">
            Primera vez: cuéntanos de tu vehículo. Lo demás lo completa el taller cuando llegues.
          </p>
          <RegistrarMoto
            primera
            corto
            alRegistrar={(nueva) => {
              setMotos([nueva]);
              setMotoId(nueva.id);
              void confirmar(nueva.id);
            }}
          />
        </>
      )}
      {esCliente && motos && motos.length > 1 && (
        <label className="flex flex-col gap-1 text-sm">
          ¿Cuál vehículo?
          <select
            value={motoId ?? ''}
            onChange={(e) => setMotoId(e.target.value || null)}
            className="rounded-md bg-white px-3 py-2 text-foreground"
          >
            <option value="">Escoge</option>
            {motos.map((m) => (
              <option key={m.id} value={m.id}>
                {m.placa} · {m.marca} {m.modelo}
              </option>
            ))}
          </select>
        </label>
      )}
      {esCliente && yaTiene && (
        <div className="flex flex-col gap-2 rounded-lg bg-white/10 p-3 text-sm">
          {yaTiene.inicio === cupo.inicio ? (
            <p>Ya tienes esta cita para {yaTiene.placa}.</p>
          ) : (
            <>
              <p>
                {yaTiene.placa} ya tiene cita el{' '}
                <span className="first-letter:lowercase">
                  {formatoDia(fechaDe(yaTiene.inicio))}
                </span>{' '}
                a las {formatoHora(yaTiene.inicio)}. ¿Quieres pasarla a esta hora?
              </p>
              <Button size="lg" onClick={() => void mover(yaTiene)}>
                Moverla a esta hora
              </Button>
            </>
          )}
          <Button
            variant="outline"
            className="text-foreground"
            onClick={() => router.replace('/mi-moto')}
          >
            Dejar la que tengo
          </Button>
        </div>
      )}
      {esCliente && motos && motos.length > 0 && !yaTiene && (
        <Button size="lg" disabled={!motoId} onClick={() => void confirmar()}>
          Confirmar reserva
        </Button>
      )}
    </div>
  );
}
