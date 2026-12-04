# 資料庫主機改用 Supabase — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Switch the app's Postgres driver from Neon's serverless driver to postgres-js so it can run on Supabase (transaction pooler at runtime, session pooler for migrations), with a DB-touching health probe, while the code still works against plain local Postgres for E2E.

**Architecture:** `getDb()` builds `drizzle(postgres(url, { prepare: false, max: 5 }))`; everything above it (`DB` type, services, Better Auth's Drizzle adapter, PGlite tests) is unchanged. The Neon WebSocket proxy layer (`wsProxy.ts`, `DATABASE_WS_PROXY`, the `wsproxy` container) is deleted because postgres-js talks to plain Postgres directly. Migrations read `DATABASE_URL_MIGRATE` with a fallback to `DATABASE_URL`. A new `GET /api/health` runs `select 1` and replaces `/api/auth/ok` as the daily uptime check's API probe.

**Tech Stack:** Next.js 16.4.6, drizzle-orm 0.45.4 (`drizzle-orm/postgres-js`), `postgres` (postgres-js, latest 3.x), drizzle-kit 0.31, Vitest 5 + PGlite, Playwright 1.65.1, Docker Compose, GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-04-supabase-host-design.md`

## Global Constraints

- Scope is host-only: no Supabase Auth, supabase-js, RLS, Storage, Realtime; no schema change; `auth.ts` and `src/server/services/*` are not edited.
- Runtime client options are exactly `{ prepare: false, max: 5 }` (`prepare: false` is required by Supabase's transaction pooler on port 6543).
- Env vars: `DATABASE_URL` (runtime; Supabase transaction pooler in production) and new `DATABASE_URL_MIGRATE` (Supabase session pooler, port 5432); migration tooling uses `DATABASE_URL_MIGRATE` when non-empty, else `DATABASE_URL`. `DATABASE_WS_PROXY` is removed everywhere.
- Never print, log, commit or ask for a real connection string; the user sets Vercel env vars and runs the cutover commands. The E2E container's `postgres:postgres` is a throw-away value, not a secret.
- `e2e/global-setup.ts` auto-migrates only a database whose URL host is `localhost` or `127.0.0.1`.
- E2E Postgres container keeps image `postgres:17-alpine@sha256:f9cf3e1f0066f0eb0c48707d864f0ac5941e9ff454a072077d97a4d278d07d73`, host port `127.0.0.1:55432`.
- `GET /api/health`: 200 `{ "ok": true }` after `select 1` succeeds; 503 `{ "ok": false }` on any failure (including `DATABASE_URL` unset); no error text in the body; header `Cache-Control: no-store`; no auth, no rate limit.
- Living docs change in the same commit as the behaviour (global CLAUDE.md); dated specs/plans only get a top line `> ⚠ 已被 <PR／新檔> 推翻：<結論>（YYYY-MM-DD）`.
- Commits: `git -c user.email='46482724+s0912758806p@users.noreply.github.com' commit …`, trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never push or merge without the user asking.

## Review Focus

1. Production on the transaction pooler with prepared statements left on fails only in production ("prepared statement already exists") — pinned by the `getDb` options test in Task 1.
2. Someone runs `npm run test:e2e` with `.env.local` pointing at a cloud DB → global-setup must not run migrations there — pinned by the `isLocalDatabaseUrl` tests in Task 1.
3. `next build` on Vercel/CI without `DATABASE_URL` must still succeed (importing `@/server/db` must not throw or connect) — pinned by the import test in Task 1.
4. A failing DB makes `/api/health` leak the driver's error (host, user) to an anonymous caller — pinned by the "no error text" test in Task 3.
5. Vercel build migrating with the runtime (transaction-pooler) URL because `DATABASE_URL_MIGRATE` was ignored — pinned by the drizzle config tests in Task 2.

---

### Task 1: Swap the driver to postgres-js and drop the Neon proxy layer

**Files:**
- Modify: `src/server/db/index.ts`, `e2e/global-setup.ts`, `e2e/docker-compose.yml`, `.github/workflows/ci.yml`, `playwright.config.ts` (header comment), `.env.example`, `package.json`, `package-lock.json`, `README.md` (E2E section, env table row for `DATABASE_WS_PROXY`, CI section)
- Create: `e2e/localDb.ts`, `test/dbClient.test.ts`, `test/e2eLocalDb.test.ts`
- Delete: `src/server/db/wsProxy.ts`, `test/dbWsProxy.test.ts`

**Interfaces:**
- Produces: `getDb(): DB` (unchanged signature); `isLocalDatabaseUrl(url: string): boolean` in `e2e/localDb.ts`.

- [ ] **Step 1: Write the failing tests**

`test/dbClient.test.ts` — mock `postgres` (default export returns a fake client object) and `drizzle-orm/postgres-js` (`drizzle` returns a sentinel); `vi.resetModules()` + `vi.stubEnv` per test; re-import `@/server/db`.

```ts
it('creates the client with prepare: false and max 5 for the transaction pooler', async () => {
  vi.stubEnv('DATABASE_URL', 'postgres://u:p@localhost:5432/db');
  const { getDb } = await import('@/server/db');
  getDb();
  expect(postgresMock).toHaveBeenCalledWith('postgres://u:p@localhost:5432/db', { prepare: false, max: 5 });
});
it('reuses one client across calls', /* getDb() twice → same object, postgresMock called once */);
it('throws when DATABASE_URL is not set', /* stubEnv '' → toThrow('DATABASE_URL is not set') */);
it('importing the module neither throws nor connects', /* import with no env → postgresMock not called */);
```

`test/e2eLocalDb.test.ts`:

```ts
it.each(['postgres://postgres:postgres@localhost:55432/e2e', 'postgres://x@127.0.0.1:5432/db'])('%s is local', (u) => expect(isLocalDatabaseUrl(u)).toBe(true));
it.each([
  'postgres://x@db.abcd.supabase.co:5432/postgres',
  'postgres://x@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres',
  'postgres://x@localhost.evil.com/db',
  'not a url',
  '',
])('%s is not local', (u) => expect(isLocalDatabaseUrl(u)).toBe(false));
```

- [ ] **Step 2: Run them to verify they fail**

Run: `npx vitest run test/dbClient.test.ts test/e2eLocalDb.test.ts`
Expected: FAIL — `postgres` not installed / `e2e/localDb` not found.

- [ ] **Step 3: Implement**

- `npm uninstall @neondatabase/serverless ws && npm install postgres` (check `npm ls ws @types/ws` afterwards; drop `@types/ws` from devDependencies if present and unused).
- `getDb()` in `src/server/db/index.ts`: `drizzle(postgres(url, { prepare: false, max: 5 }), { schema })` from `drizzle-orm/postgres-js`; keep lazy creation + cache; rewrite the header comment (driver, why `prepare: false`, PGlite in tests).
- `isLocalDatabaseUrl` in `e2e/localDb.ts`: `new URL(url).hostname` ∈ {`localhost`, `127.0.0.1`}; any parse error → `false`.
- `e2e/global-setup.ts`: when `DATABASE_URL` is set and `isLocalDatabaseUrl(DATABASE_URL)`, run `migrate(drizzle(client), { migrationsFolder: 'drizzle' })` from `drizzle-orm/postgres-js/migrator` with `postgres(url, { max: 1 })`, then `client.end()`. Update header comment (cloud DB → run `npm run db:migrate` yourself).
- Delete `src/server/db/wsProxy.ts` and `test/dbWsProxy.test.ts`.
- `e2e/docker-compose.yml`: remove the `wsproxy` service; header comment says the app connects directly.
- `.github/workflows/ci.yml`: remove `DATABASE_WS_PROXY` from the `e2e` env; header comment drops "Neon's WebSocket proxy".
- `.env.example`, `playwright.config.ts` header, README (E2E section: one container, no proxy, command without `DATABASE_WS_PROXY`; delete the env-table row; CI section; "Neon branch" option becomes "a throw-away cloud database, migrated yourself").

- [ ] **Step 4: Run unit tests, typecheck, lint**

Run: `npm test 2>&1 | tail -5 && npx tsc --noEmit && npm run lint`
Expected: all test files pass (count = previous 587 − 13 deleted + new tests), tsc and lint clean.

- [ ] **Step 5: Run E2E locally on a fresh container**

```bash
docker compose -f e2e/docker-compose.yml down -v && docker compose -f e2e/docker-compose.yml up -d --wait
DATABASE_URL=postgres://postgres:postgres@localhost:55432/e2e BETTER_AUTH_URL=http://localhost:3000 BETTER_AUTH_SECRET=$(openssl rand -base64 32) npm run test:e2e
```
Expected: `3 passed`. (A second run inside 60 s can hit the sign-up rate limit — known, wait and rerun.)

- [ ] **Step 6: Commit**

```bash
git add -A src/server/db e2e test .github/workflows/ci.yml playwright.config.ts .env.example package.json package-lock.json README.md
git commit -m "feat(db): use postgres-js instead of Neon's serverless driver"
```

### Task 2: Separate migration URL

**Files:**
- Modify: `drizzle.config.ts`, `.env.example`, `README.md` (env table, local-dev step 6, deploy steps)
- Create: `test/drizzleConfig.test.ts`

**Interfaces:**
- Produces: `migrationUrl(env: Record<string, string | undefined>): string` exported from `drizzle.config.ts` (default export unchanged in shape).

- [ ] **Step 1: Write the failing test** (`test/drizzleConfig.test.ts`)

```ts
it('prefers DATABASE_URL_MIGRATE', () => expect(migrationUrl({ DATABASE_URL: 'a', DATABASE_URL_MIGRATE: 'b' })).toBe('b'));
it('falls back to DATABASE_URL when DATABASE_URL_MIGRATE is unset or empty', () => {
  expect(migrationUrl({ DATABASE_URL: 'a' })).toBe('a');
  expect(migrationUrl({ DATABASE_URL: 'a', DATABASE_URL_MIGRATE: '' })).toBe('a');
});
it('is empty when neither is set', () => expect(migrationUrl({})).toBe(''));
```

- [ ] **Step 2: Run to verify it fails** — `npx vitest run test/drizzleConfig.test.ts` → FAIL, `migrationUrl` is not exported.

- [ ] **Step 3: Implement** `migrationUrl` and use `dbCredentials: { url: migrationUrl(process.env) }`. Add a header comment to `drizzle.config.ts`. `.env.example`: add `DATABASE_URL_MIGRATE=` with a comment (Supabase session pooler, port 5432; leave empty locally). README: env table rows for `DATABASE_URL` (Supabase transaction pooler, port 6543) and `DATABASE_URL_MIGRATE`; local-dev step 6 exports both when set.

- [ ] **Step 4: Verify** — `npx vitest run test/drizzleConfig.test.ts` PASS; `npx tsc --noEmit` clean; `DATABASE_URL=postgres://postgres:postgres@localhost:55432/e2e npm run db:migrate` against the running E2E container exits 0 (proves drizzle-kit works with the `postgres` driver installed and Neon's removed).

- [ ] **Step 5: Commit** — `feat(db): read DATABASE_URL_MIGRATE for migrations`.

### Task 3: `GET /api/health` and the uptime probe

**Files:**
- Create: `app/api/health/route.ts`, `test/api/health.test.ts`
- Modify: `.github/workflows/daily-uptime.yml` (API probe `/api/auth/ok` → `/api/health`, header comment), `docs/uptime.md` (the explanatory header only — existing rows are records and stay), `README.md` (health-check paragraph)

**Interfaces:**
- Consumes: `getDb()` from Task 1.
- Produces: `GET` handler.

- [ ] **Step 1: Write the failing tests** (`test/api/health.test.ts`, mocking `@/server/db` like `test/api/boards.test.ts` does, with a PGlite DB)

```ts
it('returns 200 { ok: true } with no-store when the database answers', async () => {
  const res = await GET();
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ ok: true });
  expect(res.headers.get('Cache-Control')).toBe('no-store');
});
it('returns 503 { ok: false } without error text when the query fails', async () => {
  h.db = { execute: () => Promise.reject(new Error('connect ECONNREFUSED db.secret-host:5432 user=postgres')) } as unknown as DB;
  const res = await GET();
  expect(res.status).toBe(503);
  const body = await res.text();
  expect(JSON.parse(body)).toEqual({ ok: false });
  expect(body).not.toContain('secret-host');
});
it('returns 503 when DATABASE_URL is missing (getDb throws)', /* getDb mock throws → 503 { ok: false } */);
```

- [ ] **Step 2: Run to verify they fail** — `npx vitest run test/api/health.test.ts` → FAIL, route module not found.

- [ ] **Step 3: Implement** `export async function GET(): Promise<Response>` in `app/api/health/route.ts`: `await getDb().execute(sql\`select 1\`)` inside try/catch; do **not** wrap in `route()` (it would turn failures into a 500 with logging); log nothing that includes the error message. Header comment: purpose (uptime + keeps the free Supabase project active), no auth, no body detail.

- [ ] **Step 4: Verify** — health tests PASS; full `npm test`, `npx tsc --noEmit`, `npm run lint` clean; with the dev server on the E2E DB, `curl -s -i localhost:3000/api/health` → `200` and `{"ok":true}`; with `docker compose -f e2e/docker-compose.yml stop postgres` → `503` `{"ok":false}`; restart the container.

- [ ] **Step 5: Update the workflow and docs.** In `daily-uptime.yml` change `probe /api/auth/ok` → `probe /api/health` and the header bullet (it now also queries the database, which keeps the free Supabase project from pausing). In `docs/uptime.md` change the API description line to `/api/health`（會查詢資料庫；2026-12-04 以前的列是 `/api/auth/ok`）. Validate YAML: `node -e "require('js-yaml').load(require('fs').readFileSync('.github/workflows/daily-uptime.yml','utf8'))"` exits 0.

- [ ] **Step 6: Commit** — `feat(api): add /api/health and probe it in the daily uptime check`.

### Task 4: Hosting docs and superseded records

**Files:**
- Modify: `README.md` (stack line 22, architecture text and mermaid node "Neon Postgres" → "Supabase Postgres", tech-stack versions line, local-dev step 2, deploy section: replace the Neon integration steps with creating two Supabase projects and setting `DATABASE_URL`/`DATABASE_URL_MIGRATE` per environment, the paragraph on `POSTGRES_*`/`NEON_*` variables, and a short "Supabase 免費專案被暫停時" note: resume from the dashboard)
- Modify (top line only): `docs/superpowers/specs/2026-12-04-e2e-in-ci-design.md`, `docs/superpowers/plans/2026-12-04-e2e-in-ci.md`, `docs/superpowers/specs/2026-11-23-focus-cockpit-nextjs-design.md`, `docs/superpowers/plans/2026-11-23-focus-cockpit-nextjs.md`

- [ ] **Step 1:** Add to each dated doc, directly under its title (below any existing ⚠ line): `> ⚠ 已被 docs/superpowers/specs/2026-12-04-supabase-host-design.md 推翻：資料庫改用 Supabase，driver 由 @neondatabase/serverless 改為 postgres-js，Neon WebSocket proxy 與 DATABASE_WS_PROXY 已移除（2026-12-04）`. For the focus-cockpit docs, phrase the overturned conclusion as the Neon host/driver choice.
- [ ] **Step 2:** Update the README hosting text as listed above.
- [ ] **Step 3: Verify no stale living-doc references remain** — `grep -rn -i "neon\|WS_PROXY\|wsproxy" README.md .env.example e2e src app test .github playwright.config.ts drizzle.config.ts docs/uptime.md` prints nothing, or only lines that deliberately describe the move (review each hit).
- [ ] **Step 4: Commit** — `docs: describe Supabase hosting, mark superseded Neon records`.

---

## Cutover (the user runs this — not part of the executor's tasks)

Executors stop after Task 4 and the final review. The user, in their own terminal and dashboards, with no connection string pasted into chat:

1. Create Supabase projects `task-scheduler` and `task-scheduler-preview` in the region matching the Vercel project's function region.
2. Preview/Development in Vercel: set `DATABASE_URL` (transaction pooler, 6543) and `DATABASE_URL_MIGRATE` (session pooler, 5432) to the preview project; deploy a Preview; sign up, create a board, drag a task; `curl <preview>/api/health` → 200.
3. Production: `pg_dump --no-owner --no-privileges -n public -n drizzle -Fc` from Neon → `pg_restore --no-owner --no-privileges` into the Supabase production project (session pooler or direct); compare `select count(*)` per table on both sides; set the Production env vars; redeploy; sign in with an existing account and confirm boards/tasks; `curl https://task-scheduler-rouge-gr925.vercel.app/api/health` → 200.
4. Keep Neon ≥ 7 days as the rollback (point `DATABASE_URL` back and redeploy); then remove the Neon integration and its `POSTGRES_*`/`PG*`/`NEON_*` variables.

Open item to confirm after cutover: that the daily `/api/health` query counts as activity for Supabase's free-plan pause rule (secondary sources say a real daily query does; Supabase's own pause page was not confirmed). If a pause still happens, record it as a known risk in the README.
