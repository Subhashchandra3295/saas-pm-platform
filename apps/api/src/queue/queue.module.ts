import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { QueueConnectionModule } from './queue-connection.module';
import { QueueConnection } from './queue-connection.provider';
import { NOTIFICATIONS_QUEUE } from './queue.constants';
import { NotificationsProcessor } from './processors/notifications.processor';

@Module({
  imports: [
    QueueConnectionModule,
    BullModule.forRootAsync({
      imports: [QueueConnectionModule],
      inject: [QueueConnection],
      useFactory: (connection: QueueConnection) => ({
        connection: connection.client,
      }),
    }),
    BullModule.registerQueue({ name: NOTIFICATIONS_QUEUE }),
  ],
  providers: [NotificationsProcessor],
  exports: [BullModule],
})
export class QueueModule {}
