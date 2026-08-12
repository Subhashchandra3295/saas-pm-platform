import { Module } from '@nestjs/common';
import { QueueConnection } from './queue-connection.provider';

@Module({
  providers: [QueueConnection],
  exports: [QueueConnection],
})
export class QueueConnectionModule {}
