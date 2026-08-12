import { NotFoundException } from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { PrismaService } from '../prisma/prisma.service';
import { CacheService } from '../redis/cache.service';

describe('ProjectsService', () => {
  let service: ProjectsService;
  let prisma: { project: Record<string, jest.Mock> };
  let cache: {
    get: jest.Mock;
    set: jest.Mock;
    del: jest.Mock;
    getOrSet: jest.Mock;
  };

  const ORG_ID = 'org-1';

  beforeEach(() => {
    prisma = {
      project: {
        create: jest.fn(),
        findMany: jest.fn(),
        findFirst: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
    };
    cache = {
      get: jest.fn(),
      set: jest.fn(),
      del: jest.fn(),
      getOrSet: jest.fn(
        (_key: string, _ttl: number, loader: () => Promise<unknown>) =>
          loader(),
      ),
    };

    service = new ProjectsService(
      prisma as unknown as PrismaService,
      cache as unknown as CacheService,
    );
  });

  it('creates a project scoped to the organization and invalidates the list cache', async () => {
    const created = { id: 'proj-1', name: 'Website', organizationId: ORG_ID };
    prisma.project.create.mockResolvedValue(created);

    const result = await service.create(ORG_ID, { name: 'Website' });

    expect(prisma.project.create).toHaveBeenCalledWith({
      data: { name: 'Website', organizationId: ORG_ID },
    });
    expect(cache.del).toHaveBeenCalledWith(`org:${ORG_ID}:projects`);
    expect(result).toBe(created);
  });

  it('reads the project list through the cache', async () => {
    const projects = [{ id: 'proj-1', organizationId: ORG_ID }];
    prisma.project.findMany.mockResolvedValue(projects);

    const result = await service.findAll(ORG_ID);

    expect(cache.getOrSet).toHaveBeenCalledWith(
      `org:${ORG_ID}:projects`,
      60,
      expect.any(Function),
    );
    expect(prisma.project.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { organizationId: ORG_ID } }),
    );
    expect(result).toBe(projects);
  });

  it('throws NotFoundException when a project does not belong to the caller organization', async () => {
    prisma.project.findFirst.mockResolvedValue(null);

    await expect(
      service.findOne(ORG_ID, 'someone-elses-project'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('does not leak a project from another organization on findOne', async () => {
    prisma.project.findFirst.mockResolvedValue(null);

    await expect(
      service.findOne(ORG_ID, 'proj-in-other-org'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.project.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'proj-in-other-org', organizationId: ORG_ID },
      }),
    );
  });
});
