# Deploying to Railway + Vercel

The API, Postgres, and Redis go on **Railway**; the Next.js frontend goes on
**Vercel**. Because the frontend's `NEXT_PUBLIC_API_URL` is baked in at build
time, and the API's `WEB_ORIGIN` (CORS) needs the frontend's final URL, deploy
in this order: **Railway → Vercel → back to Railway once to fix CORS.**

## 1. Railway — API + Postgres + Redis

1. [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub repo** → select `saas-pm-platform`.
2. On the service Railway creates, open **Settings → Root Directory** and set it to `apps/api`. Railway will detect the `Dockerfile` there automatically (it already runs `prisma migrate deploy` on boot — see `apps/api/Dockerfile`'s `CMD`).
3. In the same project, **+ New → Database → Add PostgreSQL**, and **+ New → Database → Add Redis**.
4. Open the API service's **Variables** tab and add:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (reference variable — pick it from the dropdown) |
   | `REDIS_URL` | `${{Redis.REDIS_URL}}` (same, reference the Redis plugin) |
   | `JWT_SECRET` | a strong random string — generate one with `openssl rand -base64 32`, **not** the `dev-only-change-me` value from `.env` |
   | `JWT_EXPIRES_IN_SECONDS` | `86400` |
   | `WEB_ORIGIN` | `http://localhost:3000` for now — you'll update this after step 2 |
   | `PORT` | `4000` |

   **Set `PORT=4000` explicitly.** Railway injects its own default `PORT`
   (observed: `8080`) that won't show up if you inspect variables before the
   first deploy, and it silently overrides the app's `process.env.PORT ?? 4000`
   fallback. If the domain (next step) is pointed at 4000 but the container is
   actually listening on Railway's injected port, every request 502s with
   "Application failed to respond" even though the deploy and container both
   report healthy — this cost real debugging time, don't skip this variable.

5. **Settings → Networking → Generate Domain**, and when it asks for a port,
   use **4000** (must match the `PORT` variable above) — get a public HTTPS
   URL (e.g. `https://saas-pm-platform-api-production.up.railway.app`). Copy it.
6. Confirm it's live: `curl https://<your-railway-domain>/auth/me` should return `401 Unauthorized` (not a connection error — that means the app booted and the DB migration ran).

## 2. Vercel — Web

1. [vercel.com](https://vercel.com) → **Add New → Project** → import the same `saas-pm-platform` GitHub repo.
2. Set **Root Directory** to `apps/web`. Framework preset (Next.js) is auto-detected.
3. Add an environment variable: `NEXT_PUBLIC_API_URL` = the Railway domain from step 1.6 (e.g. `https://saas-pm-platform-api-production.up.railway.app`, no trailing slash).
4. Deploy. Copy the resulting URL (e.g. `https://saas-pm-platform.vercel.app`).

## 3. Back to Railway — fix CORS

1. API service → **Variables** → set `WEB_ORIGIN` to the Vercel URL from step 2.4 (e.g. `https://saas-pm-platform.vercel.app`). Comma-separate multiple origins if you also want to allow a Vercel preview URL: `https://saas-pm-platform.vercel.app,https://saas-pm-platform-git-main-yourname.vercel.app`.
2. Railway redeploys automatically on variable change.

## 4. Verify

Visit the Vercel URL, register an organization, create a project, add a task,
assign it, log out, log back in. If registration fails with a CORS error in
the browser console, double check `WEB_ORIGIN` on Railway matches the Vercel
URL exactly (scheme + host, no trailing slash).

## Notes

- Local `docker-compose.yml` is for development only — Railway's Postgres/Redis
  plugins replace it in production, and the API's `command:` override was
  removed once migrations were baked into the Dockerfile's `CMD`.
- Rotate `JWT_SECRET` if it's ever exposed; all existing sessions will be
  invalidated (expected — that's what rotation is for).
