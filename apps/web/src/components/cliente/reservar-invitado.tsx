'use client';

import {
  type Cupo,
  ejemploPlaca,
  type OrigenReserva,
  type PaqueteServicio,
  solicitudInvitadaRecibida,
} from '@tallerlab/contracts';
import Link from 'next/link';
import { useState } from 'react';
import { Campo } from '@/components/configuracion/campo';
import { CamposMotor, type MotorEscogido } from '@/components/moto/campos-motor';
import { Button } from '@/components/ui/button';
import { peticion } from '@/lib/api';
import { responsableDeDatos, useTaller } from '@/lib/taller';
import { datosMotor, motorProbable, tipoProbable } from '@/lib/vehiculos';

/** Para qué se pide cada dato, quién lo usa y si es obligatorio: se muestra junto a su campo. */
const USO = {
  nombre:
    'Obligatorio. Para saber cómo llamarte. Lo ve el personal del taller. Solo letras y espacios.',
  email:
    'Obligatorio. Para enviarte el enlace que confirma la cita y el de seguimiento, y para reconocerte si luego creas tu cuenta. Lo usa el taller; no lo compartimos.',
  telefono:
    'Opcional. Solo si quieres que el taller te escriba por WhatsApp sobre tu vehículo. Lo ve el personal del taller.',
  placa: 'Obligatorio. Para identificar tu vehículo en el taller y tu cita. Lo ve el personal.',
  marca: 'Obligatorio. Para preparar repuestos y herramientas antes de que llegues.',
  modelo: 'Obligatorio. Para preparar repuestos y herramientas antes de que llegues.',
  cilindraje:
    'Obligatorio. La ficha del vehículo lo exige y define tiempos y repuestos. Si no lo sabes, está en la tarjeta de propiedad.',
  km: 'Obligatorio, aproximado. Para estimar cuándo toca tu próximo mantenimiento.',
} as const;

interface Props {
  readonly paquete: PaqueteServicio | null;
  readonly motivo: string;
  readonly cupo: Cupo;
  readonly origen: OrigenReserva;
  readonly alVolver: () => void;
}

const texto = (formulario: FormData, campo: string): string => String(formulario.get(campo) ?? '');

/** Reservar sin cuenta: solo los datos que la cita necesita, cada uno con su explicación. */
export function ReservarInvitado({ paquete, motivo, cupo, origen, alVolver }: Props) {
  const taller = useTaller();
  const responsable = responsableDeDatos(taller) ?? 'el taller';
  const vehiculos = taller?.vehiculos ?? 'AMBOS';
  const [placa, setPlaca] = useState('');
  const tipo = tipoProbable(placa, vehiculos);
  const esCarro = tipo === 'CARRO';
  const [motor, setMotor] = useState<MotorEscogido | null>(null);
  const [cilindraje, setCilindraje] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviadaA, setEnviadaA] = useState<string | null>(null);

  async function reservar(formulario: FormData) {
    const email = texto(formulario, 'email').trim();
    const telefono = texto(formulario, 'telefono').trim();
    setEnviando(true);
    try {
      await peticion('/reservas/invitado', solicitudInvitadaRecibida, {
        metodo: 'POST',
        cuerpo: {
          nombre: texto(formulario, 'nombre').trim(),
          email,
          ...(telefono ? { telefono } : {}),
          placa: texto(formulario, 'placa'),
          marca: texto(formulario, 'marca').trim(),
          modelo: texto(formulario, 'modelo').trim(),
          ...datosMotor(formulario),
          kmActual: Number(formulario.get('km')),
          inicio: cupo.inicio,
          origen,
          ...(paquete ? { paqueteId: paquete.id } : {}),
          ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
          aceptaTratamientoDatos: true,
        },
      });
      setEnviadaA(email);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo reservar');
    } finally {
      setEnviando(false);
    }
  }

  if (enviadaA) {
    return (
      <div className="flex flex-col gap-3 rounded-xl bg-card p-5 text-card-foreground">
        <h2 className="font-heading text-xl font-semibold">Revisa tu correo</h2>
        <p role="status">
          Te enviamos un correo a {enviadaA} para confirmar la cita
          {taller && ` en ${taller.nombre}`}. Abre el enlace que trae: la cita queda reservada solo
          cuando lo abres. El enlace vence en 30 minutos y sirve una sola vez.
        </p>
        <p className="text-sm text-muted-foreground">
          Si no llega, mira la carpeta de spam o pide la reserva de nuevo.
        </p>
      </div>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void reservar(new FormData(e.currentTarget));
      }}
      className="flex flex-col gap-4 rounded-xl bg-card p-5 text-card-foreground"
    >
      <h2 className="font-heading text-xl font-semibold">
        Reservar como invitado{taller && ` en ${taller.nombre}`}
      </h2>
      <p className="text-sm text-muted-foreground">
        No necesitas cuenta. Te pedimos solo lo que hace falta para la cita.
      </p>
      <Campo
        etiqueta="Nombre"
        name="nombre"
        autoComplete="name"
        required
        minLength={2}
        maxLength={80}
        ayuda={USO.nombre}
      />
      <Campo
        etiqueta="Correo"
        name="email"
        type="email"
        autoComplete="email"
        required
        ayuda={USO.email}
      />
      <Campo
        etiqueta="Celular (opcional)"
        name="telefono"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="300 123 4567"
        ayuda={USO.telefono}
      />
      <Campo
        etiqueta="Placa"
        name="placa"
        placeholder={ejemploPlaca(vehiculos)}
        value={placa}
        onChange={(e) => setPlaca(e.target.value)}
        autoCapitalize="characters"
        required
        ayuda={USO.placa}
      />
      <Campo
        etiqueta="Marca"
        name="marca"
        placeholder={esCarro ? 'Ribera' : 'Kuntur'}
        required
        ayuda={USO.marca}
      />
      <Campo
        etiqueta="Modelo"
        name="modelo"
        placeholder={esCarro ? 'Lagos' : 'KMAX 155'}
        required
        ayuda={USO.modelo}
      />
      <CamposMotor
        tipo={tipo}
        motor={motorProbable(motor, tipo)}
        alCambiarMotor={setMotor}
        cilindraje={cilindraje}
        alCambiarCilindraje={setCilindraje}
        ayuda={USO.cilindraje}
      />
      <Campo
        etiqueta="Kilometraje aproximado"
        name="km"
        type="number"
        inputMode="numeric"
        min={0}
        required
        ayuda={USO.km}
      />
      <section aria-labelledby="privacidad-invitado" className="rounded-lg bg-muted p-3 text-sm">
        <h3 id="privacidad-invitado" className="font-medium">
          Cómo usamos tus datos
        </h3>
        <p className="mt-1 text-muted-foreground">
          {responsable} los usa para gestionar tu cita y comunicarse contigo sobre tu vehículo. No
          los usamos para otros fines ni los vendemos. Puedes pedir que los corrijan o los borren.{' '}
          <Link href="/privacidad" target="_blank" className="text-primary underline">
            Leer la política de tratamiento de datos
          </Link>
          .
        </p>
      </section>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="acepta" required className="mt-1" />
        <span>
          Autorizo a {responsable} a tratar estos datos para gestionar mi cita y avisarme del estado
          de mi vehículo (Ley 1581 de 2012).
        </span>
      </label>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="lg" disabled={enviando}>
        Confirmar reserva
      </Button>
      <Button type="button" variant="outline" onClick={alVolver}>
        Volver
      </Button>
    </form>
  );
}
