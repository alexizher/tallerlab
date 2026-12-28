import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { RELOJ, type Reloj } from '../../../shared/domain/index.js';
import { type OutboxEvent, SubscriberRegistry } from '../../../shared/outbox/index.js';
import { ServicioNotificaciones } from '../application/servicio-notificaciones.js';
import { mensajeEncuesta } from '../domain/mensajes.js';
import { DIRECTORIO_NOTIFICACIONES, type DirectorioNotificaciones } from '../domain/puertos.js';

/** Al entregar la orden, el cliente recibe una vez el enlace para calificarla. */
@Injectable()
export class EnviarEncuestaSuscriptor implements OnModuleInit {
  readonly name = 'notificaciones.enviar_encuesta';
  readonly eventType = 'ordenes.encuesta_solicitada';

  constructor(
    private readonly registro: SubscriberRegistry,
    private readonly servicio: ServicioNotificaciones,
    @Inject(DIRECTORIO_NOTIFICACIONES) private readonly directorio: DirectorioNotificaciones,
    @Inject(RELOJ) private readonly reloj: Reloj,
  ) {}

  onModuleInit(): void {
    this.registro.register(this);
  }

  async handle(evento: OutboxEvent): Promise<void> {
    const token = await this.directorio.tokenEncuesta(evento.aggregateId, this.reloj.ahora());
    if (!token) return;
    const encontrado = await this.directorio.destinatarioDeEvento(
      evento.type,
      evento.aggregateId,
      evento.payload,
    );
    if (!encontrado) return;
    await this.servicio.notificarPorUnCanal(
      evento.id,
      evento.type,
      encontrado.destinatario,
      mensajeEncuesta(token, encontrado.contexto),
    );
  }
}
