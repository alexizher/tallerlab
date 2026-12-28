import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { z } from 'zod';
import { type OutboxEvent, SubscriberRegistry } from '../../../shared/outbox/index.js';
import { ServicioNotificaciones } from '../application/servicio-notificaciones.js';
import { mensajeCitaManana } from '../domain/mensajes.js';
import { DIRECTORIO_NOTIFICACIONES, type DirectorioNotificaciones } from '../domain/puertos.js';

const cita = z.object({ inicio: z.iso.datetime() });

/** El recordatorio se responde con botones, así que solo sale por Telegram. */
@Injectable()
export class RecordarCitaSuscriptor implements OnModuleInit {
  constructor(
    private readonly registro: SubscriberRegistry,
    private readonly servicio: ServicioNotificaciones,
    @Inject(DIRECTORIO_NOTIFICACIONES) private readonly directorio: DirectorioNotificaciones,
  ) {}

  onModuleInit(): void {
    this.registro.register({
      eventType: 'agenda.cita_manana',
      name: 'notificaciones.telegram.cita_manana',
      handle: (evento) => this.recordar(evento),
    });
  }

  private async recordar(evento: OutboxEvent): Promise<void> {
    const inicio = new Date(cita.parse(evento.payload).inicio);
    const encontrado = await this.directorio.destinatarioDeEvento(
      evento.type,
      evento.aggregateId,
      evento.payload,
    );
    if (!encontrado) return;
    const mensaje = mensajeCitaManana(evento.aggregateId, inicio, encontrado.contexto);
    await this.servicio.notificar(
      evento.id,
      evento.type,
      encontrado.destinatario,
      mensaje,
      'TELEGRAM',
    );
  }
}
