import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { type OutboxEvent, SubscriberRegistry } from '../../../shared/outbox/index.js';
import { ServicioNotificaciones } from '../application/servicio-notificaciones.js';
import { mensajeStockBajo } from '../domain/mensajes.js';
import { DIRECTORIO_NOTIFICACIONES, type DirectorioNotificaciones } from '../domain/puertos.js';

/** El stock bajo le interesa a los administradores, no a un cliente. */
@Injectable()
export class AvisarStockBajoSuscriptor implements OnModuleInit {
  readonly name = 'notificaciones.avisar_stock_bajo';
  readonly eventType = 'inventario.stock_bajo';

  constructor(
    private readonly registro: SubscriberRegistry,
    private readonly servicio: ServicioNotificaciones,
    @Inject(DIRECTORIO_NOTIFICACIONES) private readonly directorio: DirectorioNotificaciones,
  ) {}

  onModuleInit(): void {
    this.registro.register(this);
  }

  async handle(evento: OutboxEvent): Promise<void> {
    const mensaje = mensajeStockBajo(evento.payload);
    for (const admin of await this.directorio.administradores()) {
      await this.servicio.notificar(evento.id, evento.type, admin, mensaje);
    }
  }
}
