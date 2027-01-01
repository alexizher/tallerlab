'use client';

import { ejemploPlaca, type VitrinaTaller } from '@tallerlab/contracts';
import { MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { contactoTurno, mensajeTurno } from '@/lib/pedir-turno';

const CAMPO =
  'min-h-12 w-full rounded-lg border border-foreground/40 bg-card px-3 text-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

/** El taller todavía no tiene horario o puestos: en vez de un calendario vacío, cómo escribirle. */
export function PedirTurno({ taller }: { readonly taller: VitrinaTaller }) {
  const [placa, setPlaca] = useState('');
  const [motivo, setMotivo] = useState('');
  const mensaje = mensajeTurno(placa, motivo);
  const contacto = contactoTurno(taller, mensaje);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <h1 className="font-heading text-4xl leading-tight font-semibold text-balance">
        {contacto ? `Pide tu turno por ${contacto.medio}` : 'Pide tu turno en el taller'}
      </h1>
      <p className="text-lg">
        {taller.nombre} todavía no recibe reservas por esta página.{' '}
        {contacto
          ? 'Escríbele y te dice cuándo llevar tu vehículo.'
          : 'Acércate o llama para acordar cuándo llevar tu vehículo.'}
      </p>
      {taller.direccion && <p>Dirección: {taller.direccion}</p>}
      {contacto && (
        <>
          <label className="flex flex-col gap-1.5 font-medium">
            Placa (opcional)
            <input
              value={placa}
              onChange={(e) => setPlaca(e.target.value.toUpperCase())}
              placeholder={ejemploPlaca(taller.vehiculos)}
              maxLength={8}
              autoCapitalize="characters"
              autoComplete="off"
              className={CAMPO}
            />
          </label>
          <label className="flex flex-col gap-1.5 font-medium">
            ¿Qué le pasa? (opcional)
            <input
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Suena al frenar"
              maxLength={300}
              className={CAMPO}
            />
          </label>
          <a
            href={contacto.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-15 items-center justify-center gap-2.5 rounded-xl bg-estado-listo px-4 text-lg font-medium text-white hover:bg-estado-listo/90 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-estado-listo"
          >
            <MessageCircle aria-hidden className="size-6" />
            Escribir al taller
          </a>
          <p className="text-muted-foreground">Tu mensaje: &quot;{mensaje}&quot;</p>
        </>
      )}
    </div>
  );
}
