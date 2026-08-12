import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { PrismaService } from '../prisma/prisma.service';
import { CacheService } from '../redis/cache.service';
import { NOTIFICATIONS_QUEUE, NotificationJob } from '../queue/queue.constants';
import type { CreateTaskDto } from './dto/create-task.dto';
import type { UpdateTaskDto } from './dto/update-task.dto';

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
    @InjectQueue(NOTIFICATIONS_QUEUE)
    private readonly notificationsQueue: Queue,
  ) {}

  private async assertProjectInOrg(organizationId: string, projectId: string) {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, organizationId },
    });
    if (!project) {
      throw new NotFoundException('Project not found');
    }
    return project;
  }

  async findAllForProject(organizationId: string, projectId: string) {
    await this.assertProjectInOrg(organizationId, projectId);
    return this.prisma.task.findMany({
      where: { projectId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(organizationId: string, projectId: string, dto: CreateTaskDto) {
    const project = await this.assertProjectInOrg(organizationId, projectId);
    const task = await this.prisma.task.create({
      data: { title: dto.title, assigneeId: dto.assigneeId, projectId },
    });

    if (dto.assigneeId) {
      await this.notifyAssignee(dto.assigneeId, task.title, project.name);
    }
    await this.cache.del(`org:${organizationId}:projects`);
    return task;
  }

  async update(
    organizationId: string,
    projectId: string,
    taskId: string,
    dto: UpdateTaskDto,
  ) {
    const project = await this.assertProjectInOrg(organizationId, projectId);
    const existing = await this.prisma.task.findFirst({
      where: { id: taskId, projectId },
    });
    if (!existing) {
      throw new NotFoundException('Task not found');
    }

    const task = await this.prisma.task.update({
      where: { id: taskId },
      data: dto,
    });

    if (dto.assigneeId && dto.assigneeId !== existing.assigneeId) {
      await this.notifyAssignee(dto.assigneeId, task.title, project.name);
    }
    return task;
  }

  async remove(organizationId: string, projectId: string, taskId: string) {
    await this.assertProjectInOrg(organizationId, projectId);
    const existing = await this.prisma.task.findFirst({
      where: { id: taskId, projectId },
    });
    if (!existing) {
      throw new NotFoundException('Task not found');
    }
    await this.prisma.task.delete({ where: { id: taskId } });
    await this.cache.del(`org:${organizationId}:projects`);
  }

  private async notifyAssignee(
    assigneeId: string,
    taskTitle: string,
    projectName: string,
  ) {
    const assignee = await this.prisma.user.findUnique({
      where: { id: assigneeId },
    });
    if (!assignee) return;
    await this.notificationsQueue.add(NotificationJob.TaskAssigned, {
      assigneeEmail: assignee.email,
      taskTitle,
      projectName,
    });
  }
}
