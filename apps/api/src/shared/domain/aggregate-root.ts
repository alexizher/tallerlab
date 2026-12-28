import type { DomainEvent } from './domain-event.js';
import { Entity } from './entity.js';

export abstract class AggregateRoot<Id extends string = string> extends Entity<Id> {
  private events: readonly DomainEvent[] = [];

  protected record(event: DomainEvent): void {
    this.events = [...this.events, event];
  }

  /** Devuelve los eventos pendientes y los descarta del agregado. */
  pullEvents(): readonly DomainEvent[] {
    const pending = this.events;
    this.events = [];
    return pending;
  }
}
