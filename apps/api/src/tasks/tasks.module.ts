import { Module } from '@nestjs/common';
import { QueueModule } from '../queue/queue.module';
import { TasksService } from './tasks.service';
import { TasksController } from './tasks.controller';

@Module({
  imports: [QueueModule],
  controllers: [TasksController],
  providers: [TasksService],
})
export class TasksModule {}
