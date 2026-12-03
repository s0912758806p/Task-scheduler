import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { requireUser } from '@/server/auth';
import type { DB } from '@/server/db';
import { boards, tasks, user } from '@/server/db/schema';
import { ApiError } from '@/server/errors';
import { USER_LIMITS, limitUser } from '@/server/rateLimit';
import { ensureDefaultBoard } from '@/server/services/boards';
import {
  MAX_BOARDS_PER_USER,
  MAX_TASK_ROWS_PER_USER,
  TRASH_RETENTION_MS,
  assertTaskQuota,
} from '@/server/services/quota';
import { closeTestDb, createTestDb, seedUser } from '../helpers/db';
import { call } from '../helpers/route';
import { POST as createBoardRoute } from '../../app/api/boards/route';
import { POST as createTaskRoute } from '../../app/api/tasks/route';

const h = vi.hoisted(() => ({ db: undefined as unknown as DB }));
vi.mock('@/server/auth', () => ({ requireUser: vi.fn() }));
vi.mock('@/server/db', () => ({ getDb: () => h.db }));

let a: { id: string; email: string };
let boardId: string;

beforeAll(async () => {
  h.db = await createTestDb();
});
afterAll(async () => {
  await closeTestDb(h.db);
});
beforeEach(async () => {
  await h.db.delete(user);
  a = await seedUser(h.db);
  await ensureDefaultBoard(h.db, a.id);
  boardId = (await h.db.select().from(boards).where(eq(boards.userId, a.id)))[0].id;
  vi.mocked(requireUser).mockResolvedValue({ id: a.id, email: a.email, name: 'x', image: null });
});

/** Inserts n task rows in chunks (one statement would pass Postgres' 65,535-parameter limit). */
async function seedTasks(n: number, deletedAt: Date | null = null): Promise<void> {
  const all = Array.from({ length: n }, (_, i) => ({ userId: a.id, boardId, title: `t${i}`, position: i, deletedAt }));
  for (let i = 0; i < all.length; i += 5000) await h.db.insert(tasks).values(all.slice(i, i + 5000));
}

describe('per-user rate limit', () => {
  it('allows max requests per window, then 429 with Retry-After; resets after the window', async () => {
    const { max, windowMs } = USER_LIMITS.import;
    const t0 = 1_000_000;
    for (let i = 0; i < max; i++) await limitUser(h.db, a.id, 'import', t0 + i);
    const err = await limitUser(h.db, a.id, 'import', t0 + 10_000).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 429, code: 'RATE_LIMITED', details: { retryAfter: 50 } });
    expect((err as ApiError).headers).toEqual({ 'Retry-After': '50' });
    await expect(limitUser(h.db, a.id, 'import', t0 + windowMs)).resolves.toBeUndefined();
  });

  it('buckets are independent per user and per bucket', async () => {
    const b = await seedUser(h.db);
    const t0 = 2_000_000;
    for (let i = 0; i < USER_LIMITS.import.max; i++) await limitUser(h.db, a.id, 'import', t0);
    await expect(limitUser(h.db, a.id, 'write', t0)).resolves.toBeUndefined();
    await expect(limitUser(h.db, b.id, 'import', t0)).resolves.toBeUndefined();
  });

  it('a write route answers 429 RATE_LIMITED with a Retry-After header once over the limit', async () => {
    for (let i = 0; i < USER_LIMITS.write.max; i++) await limitUser(h.db, a.id, 'write');
    const res = await createBoardRoute(
      new Request('http://localhost/api/boards', {
        method: 'POST',
        body: JSON.stringify({ name: 'x' }),
        headers: { 'content-type': 'application/json' },
      }),
    );
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toMatch(/^\d+$/);
    expect((await res.json()).error.code).toBe('RATE_LIMITED');
  });
});

describe('per-user quotas', () => {
  it(`refuses board number ${MAX_BOARDS_PER_USER + 1} with 409 BOARD_LIMIT_REACHED`, async () => {
    await h.db.insert(boards).values(
      Array.from({ length: MAX_BOARDS_PER_USER - 1 }, (_, i) => ({ userId: a.id, name: `b${i}`, position: i + 10 })),
    );
    const res = await call(createBoardRoute, { method: 'POST', url: '/api/boards', body: { name: 'one too many' } });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('BOARD_LIMIT_REACHED');
  });

  it('counts soft-deleted tasks too and refuses a task past the quota', async () => {
    await seedTasks(MAX_TASK_ROWS_PER_USER - 1, new Date());
    await seedTasks(1);
    const res = await call(createTaskRoute, { method: 'POST', url: '/api/tasks', body: { boardId, title: 'x' } });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('TASK_LIMIT_REACHED');
  });

  it('purges tasks soft-deleted longer ago than the retention window before counting', async () => {
    const old = new Date(Date.now() - TRASH_RETENTION_MS - 60_000);
    await seedTasks(MAX_TASK_ROWS_PER_USER, old);
    await seedTasks(3, new Date());
    await expect(assertTaskQuota(h.db, a.id, 1)).resolves.toBeUndefined();
    const left = await h.db.select({ id: tasks.id }).from(tasks).where(eq(tasks.userId, a.id));
    expect(left).toHaveLength(3); // only the recently deleted ones survive the purge
  });
});
