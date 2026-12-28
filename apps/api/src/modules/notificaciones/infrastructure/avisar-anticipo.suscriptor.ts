import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { type OutboxEvent, SubscriberRegistry } from '../../../shared/outbox/index.js';
import { ServicioNotificaciones } from '../application/servicio-notificaciones.js';
import { mensajeAnticipoSubido } from '../domain/mensajes.js';
import { DIRECTORIO_NOTIFICACIONES, type DirectorioNotificaciones } from '../domain/puertos.js';

/** Un comprobante de anticipo le interesa a mostrador (admin y recepción), no al cliente. */
@Injectable()
export class AvisarAnticipoSuscriptor implements OnModuleInit {
  readonly name = 'notificaciones.avisar_anticipo_subido';
  readonly eventType = 'ordenes.comprobante_anticipo_subido';

  constructor(
    private readonly registro: SubscriberRegistry,
    private readonly servicio: ServicioNotificaciones,
    @Inject(DIRECTORIO_NOTIFICACIONES) private readonly directorio: DirectorioNotificaciones,
  ) {}

  onModuleInit(): void {
    this.registro.register(this);
  }

  async handle(evento: OutboxEvent): Promise<void> {
    // La placa y la orden salen del dueño de la moto; el aviso va al personal.
    const encontrado = await this.directorio.destinatarioDeEvento(
      evento.type,
      evento.aggregateId,
      evento.payload,
    );
    if (!encontrado) return;
    const mensaje = mensajeAnticipoSubido(evento.payload, encontrado.contexto);
    for (const persona of await this.directorio.personalDeMostrador()) {
      await this.servicio.notificar(evento.id, evento.type, persona, mensaje);
    }
  }
}
