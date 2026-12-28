import { Injectable } from '@nestjs/common';
import type { EventSubscriber } from './event-subscriber.js';

/** Los módulos registran sus suscriptores aquí en onModuleInit. */
@Injectable()
export class SubscriberRegistry {
  private subscribers: readonly EventSubscriber[] = [];

  register(subscriber: EventSubscriber): void {
    if (this.subscribers.some((s) => s.name === subscriber.name)) {
      throw new Error(`Suscriptor duplicado: ${subscriber.name}`);
    }
    this.subscribers = [...this.subscribers, subscriber];
  }

  forType(eventType: string): readonly EventSubscriber[] {
    return this.subscribers.filter((s) => s.eventType === eventType);
  }
}
