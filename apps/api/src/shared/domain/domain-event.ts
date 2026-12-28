import { randomUUID } from 'node:crypto';

export type EventPayload = Readonly<Record<string, unknown>>;

export abstract class DomainEvent<P extends EventPayload = EventPayload> {
  abstract readonly type: string;
  readonly id: string = randomUUID();

  constructor(
    readonly aggregateId: string,
    readonly payload: P,
    readonly occurredAt: Date = new Date(),
  ) {}
}
