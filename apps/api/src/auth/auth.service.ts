import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import * as bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { NOTIFICATIONS_QUEUE, NotificationJob } from '../queue/queue.constants';
import type { RegisterDto } from './dto/register.dto';
import type { LoginDto } from './dto/login.dto';
import type { JwtPayload } from './types/jwt-payload.type';

const SALT_ROUNDS = 12;

function slugify(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const suffix = randomBytes(3).toString('hex');
  return `${base || 'org'}-${suffix}`;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @InjectQueue(NOTIFICATIONS_QUEUE)
    private readonly notificationsQueue: Queue,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, SALT_ROUNDS);

    const { organization, user } = await this.prisma.$transaction(
      async (tx) => {
        const organization = await tx.organization.create({
          data: {
            name: dto.organizationName,
            slug: slugify(dto.organizationName),
          },
        });

        const user = await tx.user.create({
          data: {
            email: dto.email,
            name: dto.name,
            passwordHash,
            role: Role.OWNER,
            organizationId: organization.id,
          },
        });

        return { organization, user };
      },
    );

    await this.notificationsQueue.add(NotificationJob.WelcomeEmail, {
      email: user.email,
      name: user.name,
      organizationName: organization.name,
    });

    return this.buildAuthResponse(
      user.id,
      user.email,
      user.name,
      organization.id,
      user.role,
      organization.name,
    );
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: { organization: true },
    });
    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.buildAuthResponse(
      user.id,
      user.email,
      user.name,
      user.organizationId,
      user.role,
      user.organization.name,
    );
  }

  private buildAuthResponse(
    userId: string,
    email: string,
    name: string,
    organizationId: string,
    role: Role,
    organizationName: string,
  ) {
    const payload: JwtPayload = { sub: userId, email, organizationId, role };
    return {
      accessToken: this.jwt.sign(payload),
      user: { id: userId, email, name, role, organizationId, organizationName },
    };
  }
}
