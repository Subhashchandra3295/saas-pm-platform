import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import type { Response } from 'supertest';
import type { App } from 'supertest/types';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module';

interface AuthResponseBody {
  accessToken: string;
  user: { id: string; email: string };
}

interface ProjectBody {
  id: string;
  name: string;
}

interface TaskBody {
  id: string;
  title: string;
}

function body<T>(res: Response): T {
  return res.body as T;
}

describe('Auth + multi-tenancy (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  function uniqueEmail() {
    return `test-${randomUUID()}@example.com`;
  }

  async function registerAndGetToken(
    overrides: Partial<{
      organizationName: string;
      name: string;
      email: string;
      password: string;
    }> = {},
  ): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        organizationName: overrides.organizationName ?? 'Acme Inc',
        name: overrides.name ?? 'Ada Lovelace',
        email: overrides.email ?? uniqueEmail(),
        password: overrides.password ?? 'supersecret1',
      })
      .expect(201);
    return body<AuthResponseBody>(res).accessToken;
  }

  it('rejects registration with a weak password', async () => {
    await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        organizationName: 'Weak Co',
        name: 'Test User',
        email: uniqueEmail(),
        password: 'short',
      })
      .expect(400);
  });

  it('registers, logs in, and returns the authenticated profile', async () => {
    const email = uniqueEmail();
    const registerRes = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        organizationName: 'Acme Inc',
        name: 'Ada Lovelace',
        email,
        password: 'supersecret1',
      })
      .expect(201);
    const registerBody = body<AuthResponseBody>(registerRes);

    expect(registerBody.accessToken).toBeDefined();
    expect(registerBody.user.email).toBe(email);

    const loginRes = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'supersecret1' })
      .expect(200);
    const token = body<AuthResponseBody>(loginRes).accessToken;

    const meRes = await request(app.getHttpServer())
      .get('/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(body<{ email: string }>(meRes).email).toBe(email);
  });

  it('rejects login with a wrong password', async () => {
    const email = uniqueEmail();
    await registerAndGetToken({ email });

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'totally-wrong' })
      .expect(401);
  });

  it('rejects unauthenticated access to protected routes', async () => {
    await request(app.getHttpServer()).get('/projects').expect(401);
  });

  it('isolates projects between organizations', async () => {
    const tokenA = await registerAndGetToken({
      organizationName: 'Org A',
      name: 'Owner A',
    });
    const tokenB = await registerAndGetToken({
      organizationName: 'Org B',
      name: 'Owner B',
    });

    const projectRes = await request(app.getHttpServer())
      .post('/projects')
      .set('Authorization', `Bearer ${tokenA}`)
      .send({ name: 'Org A secret project' })
      .expect(201);
    const projectId = body<ProjectBody>(projectRes).id;

    // Org B cannot see Org A's project in its list.
    const listResB = await request(app.getHttpServer())
      .get('/projects')
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(200);
    const projectsB = body<ProjectBody[]>(listResB);
    expect(projectsB.find((p) => p.id === projectId)).toBeUndefined();

    // Org B cannot fetch Org A's project directly.
    await request(app.getHttpServer())
      .get(`/projects/${projectId}`)
      .set('Authorization', `Bearer ${tokenB}`)
      .expect(404);

    // Org A can fetch its own project.
    await request(app.getHttpServer())
      .get(`/projects/${projectId}`)
      .set('Authorization', `Bearer ${tokenA}`)
      .expect(200);
  });

  it('creates a task under a project and lists it', async () => {
    const token = await registerAndGetToken({
      organizationName: 'Task Co',
      name: 'Owner',
    });

    const projectRes = await request(app.getHttpServer())
      .post('/projects')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Project With Tasks' })
      .expect(201);
    const projectId = body<ProjectBody>(projectRes).id;

    await request(app.getHttpServer())
      .post(`/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Write onboarding docs' })
      .expect(201);

    const tasksRes = await request(app.getHttpServer())
      .get(`/projects/${projectId}/tasks`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const tasks = body<TaskBody[]>(tasksRes);

    expect(tasks).toHaveLength(1);
    expect(tasks[0].title).toBe('Write onboarding docs');
  });
});
