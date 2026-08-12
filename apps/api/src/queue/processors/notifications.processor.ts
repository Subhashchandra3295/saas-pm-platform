import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { NOTIFICATIONS_QUEUE, NotificationJob } from '../queue.constants';

export interface WelcomeEmailPayload {
  email: string;
  name: string;
  organizationName: string;
}

export interface TaskAssignedPayload {
  assigneeEmail: string;
  taskTitle: string;
  projectName: string;
}

@Processor(NOTIFICATIONS_QUEUE)
export class NotificationsProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationsProcessor.name);

  process(job: Job): Promise<void> {
    switch (job.name as NotificationJob) {
      case NotificationJob.WelcomeEmail: {
        const { email, name, organizationName } =
          job.data as WelcomeEmailPayload;
        // In production this would call a transactional email provider (e.g. Postmark, SES).
        this.logger.log(
          `[welcome-email] Hi ${name}, welcome to ${organizationName}! (sent to ${email})`,
        );
        break;
      }
      case NotificationJob.TaskAssigned: {
        const { assigneeEmail, taskTitle, projectName } =
          job.data as TaskAssignedPayload;
        this.logger.log(
          `[task-assigned] "${taskTitle}" in ${projectName} was assigned to ${assigneeEmail}`,
        );
        break;
      }
      default:
        this.logger.warn(`Unhandled job type: ${job.name}`);
    }
    return Promise.resolve();
  }
}
