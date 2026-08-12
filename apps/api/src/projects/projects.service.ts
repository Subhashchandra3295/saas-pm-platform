import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CacheService } from '../redis/cache.service';
import type { CreateProjectDto } from './dto/create-project.dto';
import type { UpdateProjectDto } from './dto/update-project.dto';

const PROJECT_LIST_TTL_SECONDS = 60;

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService,
  ) {}

  private listCacheKey(organizationId: string): string {
    return `org:${organizationId}:projects`;
  }

  async create(organizationId: string, dto: CreateProjectDto) {
    const project = await this.prisma.project.create({
      data: { ...dto, organizationId },
    });
    await this.cache.del(this.listCacheKey(organizationId));
    return project;
  }

  async findAll(organizationId: string) {
    return this.cache.getOrSet(
      this.listCacheKey(organizationId),
      PROJECT_LIST_TTL_SECONDS,
      () =>
        this.prisma.project.findMany({
          where: { organizationId },
          orderBy: { createdAt: 'desc' },
          include: { _count: { select: { tasks: true } } },
        }),
    );
  }

  async findOne(organizationId: string, id: string) {
    const project = await this.prisma.project.findFirst({
      where: { id, organizationId },
      include: { tasks: true },
    });
    if (!project) {
      throw new NotFoundException('Project not found');
    }
    return project;
  }

  async update(organizationId: string, id: string, dto: UpdateProjectDto) {
    await this.findOne(organizationId, id);
    const project = await this.prisma.project.update({
      where: { id },
      data: dto,
    });
    await this.cache.del(this.listCacheKey(organizationId));
    return project;
  }

  async remove(organizationId: string, id: string) {
    await this.findOne(organizationId, id);
    await this.prisma.project.delete({ where: { id } });
    await this.cache.del(this.listCacheKey(organizationId));
  }
}
