import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { z } from 'zod';
import { type OutboxEvent, SubscriberRegistry } from '../../../shared/outbox/index.js';
import { ServicioNotificaciones } from '../application/servicio-notificaciones.js';
import { mensajeCalificacionBaja } from '../domain/mensajes.js';
import { DIRECTORIO_NOTIFICACIONES, type DirectorioNotificaciones } from '../domain/puertos.js';

const calificacionBaja = z.object({ estrellas: z.number().int().min(1).max(3) });

@Injectable()
export class AvisarCalificacionBajaSuscriptor implements OnModuleInit {
  readonly name = 'notificaciones.avisar_calificacion_baja';
  readonly eventType = 'ordenes.calificacion_baja';

  constructor(
    private readonly registro: SubscriberRegistry,
    private readonly servicio: ServicioNotificaciones,
    @Inject(DIRECTORIO_NOTIFICACIONES) private readonly directorio: DirectorioNotificaciones,
  ) {}

  onModuleInit(): void {
    this.registro.register(this);
  }

  async handle(evento: OutboxEvent): Promise<void> {
    const { estrellas } = calificacionBaja.parse(evento.payload);
    const mensaje = mensajeCalificacionBaja(evento.aggregateId, estrellas);
    for (const admin of await this.directorio.administradores()) {
      await this.servicio.notificar(evento.id, evento.type, admin, mensaje);
    }
  }
}
