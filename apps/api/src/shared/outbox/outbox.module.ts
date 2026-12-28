import { Global, Module } from '@nestjs/common';
import { OutboxDispatcher } from './outbox.dispatcher.js';
import { OutboxPoller } from './outbox.poller.js';
import { OutboxWriter } from './outbox.writer.js';
import { SubscriberRegistry } from './subscriber-registry.js';

@Global()
@Module({
  providers: [OutboxWriter, OutboxDispatcher, OutboxPoller, SubscriberRegistry],
  exports: [OutboxWriter, SubscriberRegistry, OutboxDispatcher],
})
export class OutboxModule {}
