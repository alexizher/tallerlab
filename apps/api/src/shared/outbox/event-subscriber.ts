/** Evento tal como sale del outbox hacia los suscriptores. */
export interface OutboxEvent {
  readonly id: string;
  readonly type: string;
  readonly aggregateId: string;
  readonly payload: Readonly<Record<string, unknown>>;
  readonly occurredAt: Date;
}

export interface EventSubscriber {
  /** Nombre único y estable: se guarda en evento_procesado. */
  readonly name: string;
  readonly eventType: string;
  handle(event: OutboxEvent): Promise<void>;
}
