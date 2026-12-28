import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { z } from 'zod';
import { type OutboxEvent, SubscriberRegistry } from '../../../shared/outbox/index.js';
import { ServicioNotificaciones } from '../application/servicio-notificaciones.js';
import { DIRECTORIO_NOTIFICACIONES, type DirectorioNotificaciones } from '../domain/puertos.js';

const pago = z.object({ titulo: z.string(), cuerpo: z.string() });
const asignacion = z.object({ mecanicoId: z.uuid() });
const estado = z.object({ a: z.string().regex(/^[A-Z_]+$/) });

@Injectable()
export class TelegramInternoSuscriptor implements OnModuleInit {
  constructor(
    private readonly registry: SubscriberRegistry,
    private readonly servicio: ServicioNotificaciones,
    @Inject(DIRECTORIO_NOTIFICACIONES) private readonly directorio: DirectorioNotificaciones,
  ) {}

  onModuleInit() {
    this.registry.register({
      eventType: 'cobros.aviso_telegram',
      name: 'notificaciones.telegram.cobros',
      handle: (evento) => this.cobro(evento),
    });
    this.registry.register({
      eventType: 'ordenes.estado_cambiado',
      name: 'notificaciones.telegram.mecanico',
      handle: (evento) => this.orden(evento),
    });
    this.registry.register({
      eventType: 'ordenes.mecanico_asignado',
      name: 'notificaciones.telegram.asignacion',
      handle: (evento) => this.asignada(evento),
    });
    this.registry.register({
      eventType: 'ordenes.repuesto_aprobado',
      name: 'notificaciones.telegram.repuesto_aprobado',
      handle: (evento) => this.alMecanico(evento, 'Aprobaron un repuesto de esta orden.'),
    });
    this.registry.register({
      eventType: 'ordenes.repuesto_rechazado',
      name: 'notificaciones.telegram.repuesto_rechazado',
      handle: (evento) =>
        this.alMecanico(evento, 'Rechazaron un repuesto de esta orden. No lo instales.'),
    });
  }

  private async cobro(evento: OutboxEvent) {
    const mensaje = pago.parse(evento.payload);
    for (const persona of await this.directorio.administradores()) {
      await this.servicio.notificar(
        evento.id,
        evento.type,
        persona,
        {
          ...mensaje,
          ruta: '/taller/suscripcion',
        },
        'TELEGRAM',
      );
    }
  }

  private async orden(evento: OutboxEvent) {
    const cambio = estado.safeParse(evento.payload);
    if (!cambio.success) return;
    const nuevoEstado = cambio.data.a.replaceAll('_', ' ').toLocaleLowerCase('es-CO');
    await this.alMecanico(evento, `La orden pasó a ${nuevoEstado}.`);
  }

  private asignada(evento: OutboxEvent) {
    const { mecanicoId } = asignacion.parse(evento.payload);
    return this.alMecanico(evento, 'Te asignaron esta orden.', mecanicoId);
  }

  /** Con `esperado`, solo avisa si la orden sigue a nombre de esa persona. */
  private async alMecanico(evento: OutboxEvent, cuerpo: string, esperado?: string) {
    const orden = await this.directorio.mecanicoDeOrden(evento.aggregateId);
    if (!orden || (esperado && orden.destinatario.usuarioId !== esperado)) return;
    await this.servicio.notificar(
      evento.id,
      evento.type,
      orden.destinatario,
      {
        titulo: `Orden ${orden.numero}`,
        cuerpo,
        ruta: `/taller/ordenes/${evento.aggregateId}`,
      },
      'TELEGRAM',
    );
  }
}
