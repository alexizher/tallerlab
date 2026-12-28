import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import {
  type EventSubscriber,
  type OutboxEvent,
  SubscriberRegistry,
} from '../../../shared/outbox/index.js';
import { PENDIENTES_REPOSITORIO, type PendientesRepositorio } from '../domain/pendientes.js';
import { ServicioNotificaciones } from '../application/servicio-notificaciones.js';
import { EVENTOS_AVISADOS, mensajePara } from '../domain/mensajes.js';
import { DIRECTORIO_NOTIFICACIONES, type DirectorioNotificaciones } from '../domain/puertos.js';

/** Un suscriptor por evento avisado: cada uno decide el texto y a quién va. */
@Injectable()
export class NotificarClienteSuscriptor implements OnModuleInit {
  constructor(
    private readonly registro: SubscriberRegistry,
    private readonly servicio: ServicioNotificaciones,
    @Inject(PENDIENTES_REPOSITORIO) private readonly buzon: PendientesRepositorio,
    @Inject(DIRECTORIO_NOTIFICACIONES) private readonly directorio: DirectorioNotificaciones,
  ) {}

  onModuleInit(): void {
    for (const tipo of EVENTOS_AVISADOS) {
      const suscriptor: EventSubscriber = {
        name: `notificaciones.avisar.${tipo}`,
        eventType: tipo,
        handle: (evento) => this.avisar(evento),
      };
      this.registro.register(suscriptor);
    }
  }

  async avisar(evento: OutboxEvent): Promise<void> {
    const encontrado = await this.directorio.destinatarioDeEvento(
      evento.type,
      evento.aggregateId,
      evento.payload,
    );
    if (!encontrado) return;
    const mensaje = mensajePara(evento.type, evento.payload, encontrado.contexto);
    if (!mensaje) return;
    // Persistir antes de enviar push: el worker ya puede consultar el mismo contador.
    await this.buzon.registrar({
      eventoId: evento.id,
      usuarioId: encontrado.destinatario.usuarioId,
      tipo: evento.type,
      mensaje,
    });
    await this.servicio.notificar(evento.id, evento.type, encontrado.destinatario, mensaje);
  }
}
