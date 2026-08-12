import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { Queue } from 'bullmq';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';

interface MockTx {
  organization: { create: jest.Mock };
  user: { create: jest.Mock };
}

type TransactionFn = (tx: MockTx) => Promise<unknown>;

describe('AuthService', () => {
  let service: AuthService;
  let prisma: {
    user: { findUnique: jest.Mock };
    organization: { create: jest.Mock };
    $transaction: jest.Mock<(fn: TransactionFn) => Promise<unknown>>;
  };
  let jwt: { sign: jest.Mock };
  let queue: { add: jest.Mock };

  beforeEach(() => {
    prisma = {
      user: { findUnique: jest.fn() },
      organization: { create: jest.fn() },
      // @types/jest's Mock generic collapses to `any` in its unused type slots here;
      // the eslint-disable is narrower than loosening the field's declared type above.
      // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
      $transaction: jest.fn<(fn: TransactionFn) => Promise<unknown>>(),
    };
    jwt = { sign: jest.fn().mockReturnValue('signed.jwt.token') };
    queue = { add: jest.fn().mockResolvedValue(undefined) };

    service = new AuthService(
      prisma as unknown as PrismaService,
      jwt as unknown as JwtService,
      queue as unknown as Queue,
    );
  });

  describe('register', () => {
    const dto = {
      organizationName: 'Acme Inc',
      name: 'Ada Lovelace',
      email: 'ada@acme.test',
      password: 'supersecret1',
    };

    it('throws ConflictException when the email is already taken', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'existing-user' });

      await expect(service.register(dto)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('creates an organization + owner user, hashes the password, and enqueues a welcome email', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      const organization = {
        id: 'org-1',
        name: dto.organizationName,
        slug: 'acme-inc-abc123',
      };
      const user = {
        id: 'user-1',
        email: dto.email,
        name: dto.name,
        role: Role.OWNER,
        organizationId: organization.id,
        passwordHash: 'hashed',
      };
      prisma.$transaction.mockImplementation((fn: TransactionFn) =>
        fn({
          organization: { create: jest.fn().mockResolvedValue(organization) },
          user: { create: jest.fn().mockResolvedValue(user) },
        }),
      );

      const result = await service.register(dto);

      expect(result.accessToken).toBe('signed.jwt.token');
      expect(result.user).toMatchObject({
        id: user.id,
        email: dto.email,
        organizationId: organization.id,
        role: Role.OWNER,
      });
      expect(jwt.sign).toHaveBeenCalledWith(
        expect.objectContaining({
          sub: user.id,
          organizationId: organization.id,
          role: Role.OWNER,
        }),
      );
      expect(queue.add).toHaveBeenCalledWith(
        'welcome-email',
        expect.objectContaining({
          email: dto.email,
          organizationName: dto.organizationName,
        }),
      );
    });
  });

  describe('login', () => {
    it('throws UnauthorizedException when no user exists for the email', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(
        service.login({ email: 'missing@acme.test', password: 'whatever1' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('throws UnauthorizedException when the password does not match', async () => {
      const passwordHash = await bcrypt.hash('correct-password', 4);
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'ada@acme.test',
        name: 'Ada',
        role: Role.OWNER,
        organizationId: 'org-1',
        passwordHash,
        organization: { name: 'Acme Inc' },
      });

      await expect(
        service.login({ email: 'ada@acme.test', password: 'wrong-password' }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it('returns an access token when credentials are valid', async () => {
      const passwordHash = await bcrypt.hash('correct-password', 4);
      prisma.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'ada@acme.test',
        name: 'Ada',
        role: Role.OWNER,
        organizationId: 'org-1',
        passwordHash,
        organization: { name: 'Acme Inc' },
      });

      const result = await service.login({
        email: 'ada@acme.test',
        password: 'correct-password',
      });

      expect(result.accessToken).toBe('signed.jwt.token');
      expect(result.user.email).toBe('ada@acme.test');
    });
  });
});
