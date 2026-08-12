# SaaS PM Platform

A multi-tenant project management platform — organizations, projects, and tasks
— built to demonstrate production-style full-stack architecture: tenant-scoped
auth, Redis-cached reads, BullMQ background jobs, and a typed Next.js frontend
talking to a NestJS API.

**Live demo:** [saas-pm-platform.vercel.app](https://saas-pm-platform.vercel.app) (frontend on Vercel, API on Railway — see [DEPLOYMENT.md](./DEPLOYMENT.md))

## Problem

Most portfolio CRUD apps skip the parts that actually make a SaaS product hard:
isolating tenants from each other, not hammering the database on every read,
and doing slow work (emails, notifications) off the request path. This project
implements all three end to end, not just the happy-path CRUD.

## Architecture

```
┌─────────────────┐        HTTPS/JSON        ┌──────────────────────┐
│   Next.js Web    │ ───────────────────────▶ │      NestJS API      │
│  (App Router,     │ ◀─────────────────────── │  (JWT auth, guards,  │
│   TS, Tailwind)   │                          │   validation)        │
└─────────────────┘                          └──────────┬───────────┘
                                                          │
                              ┌───────────────────────────┼───────────────────────────┐
                              ▼                           ▼                           ▼
                     ┌────────────────┐        ┌──────────────────┐        ┌──────────────────┐
                     │   PostgreSQL    │        │       Redis        │        │      BullMQ        │
                     │ (Prisma ORM,    │        │  (read-through     │        │ (welcome emails,   │
                     │  tenant-scoped  │        │   cache for the    │        │  task-assignment    │
                     │  rows via       │        │   project list)    │        │  notifications,     │
                     │  organizationId)│        │                    │        │  processed by a     │
                     └────────────────┘        └──────────────────┘        │  worker in-process) │
                                                                             └──────────────────┘
```

- **Auth**: JWT (`@nestjs/jwt` + `passport-jwt`). Every token carries `organizationId`,
  so every downstream query is scoped to the caller's tenant — verified by an
  e2e test that registers two organizations and asserts neither can read or
  fetch the other's projects.
- **Caching**: the project list endpoint is cache-aside through Redis
  (`CacheService.getOrSet`), invalidated on any write to that organization's
  projects/tasks.
- **Background jobs**: registering an org and assigning a task both enqueue a
  BullMQ job (`NotificationsProcessor`) instead of doing the "send a
  notification" work inline on the request.
- **Multi-tenancy**: every table that isn't global (`Project`, `Task`, `User`)
  carries an `organizationId` (directly or via its parent), and every service
  method takes the caller's `organizationId` as a required first argument —
  there's no code path that queries by ID alone.

## Stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 16 (App Router, TypeScript, Tailwind v4) |
| Backend | NestJS 11, Prisma 6, PostgreSQL |
| Cache / Queue | Redis, BullMQ |
| Auth | JWT (passport-jwt), bcrypt |
| Infra | Docker Compose, GitHub Actions CI |
| Tests | Jest (unit), Supertest (e2e), Playwright (manual browser verification) |

## Project layout

```
apps/
  api/   NestJS backend (auth, projects, tasks, queue, redis, prisma)
  web/   Next.js frontend (dashboard, project detail, auth pages)
docker-compose.yml   Postgres + Redis + api + web, wired together
.github/workflows/ci.yml   lint, build, and test both apps on every push
```

## Running locally

### Option A — Docker Compose (closest to production)

```bash
docker compose up -d --build
# web:  http://localhost:3000
# api:  http://localhost:4000
```

### Option B — Native dev (hot reload)

```bash
# 1. Start just the datastores
docker compose up -d postgres redis

# 2. API
cd apps/api
cp .env.example .env
npm install
npx prisma migrate dev
npm run start:dev        # http://localhost:4000

# 3. Web (separate terminal)
cd apps/web
cp .env.local.example .env.local
npm install
npm run dev               # http://localhost:3000
```

## Testing

```bash
cd apps/api
npm test          # unit tests (services, mocked Prisma/Redis/queue)
npm run test:e2e  # boots the real Nest app against Postgres + Redis,
                   # exercises auth, tenant isolation, and task creation over HTTP

cd apps/web
npm run lint
npm run build      # type-checks the whole app
```

## Verification checklist

- [x] `docker compose up -d --build` reproduces the full stack from a fresh clone
- [x] CI (`.github/workflows/ci.yml`) lints, builds, and tests both apps on every push, with real Postgres/Redis service containers for the API's e2e suite
- [x] Auth, tenant isolation, and task/queue flows covered by e2e tests
- [x] Golden path (register → dashboard → create project → add task → assign → advance status → logout → re-login) verified in a real browser via Playwright, zero console errors
