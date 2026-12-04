// GET /api/health: 200 { ok: true } after a real `select 1`, 503 { ok: false } on any failure, with
// no error detail (it is public) and no caching.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DB } from '@/server/db';
import { closeTestDb, createTestDb } from '../helpers/db';
import { GET } from '../../app/api/health/route';

const h = vi.hoisted(() => ({ db: undefined as unknown as DB, getDb: undefined as unknown as () => DB }));
vi.mock('@/server/db', () => ({ getDb: () => h.getDb() }));

let real: DB;
beforeAll(async () => {
  real = await createTestDb();
});
afterAll(async () => {
  await closeTestDb(real);
});
beforeEach(() => {
  h.getDb = () => real;
});

describe('GET /api/health', () => {
  it('returns 200 { ok: true } with no-store when the database answers', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  it('returns 503 { ok: false } without error text when the query fails', async () => {
    h.getDb = () =>
      ({
        execute: () => Promise.reject(new Error('connect ECONNREFUSED db.secret-host:5432 user=postgres')),
      }) as unknown as DB;
    const res = await GET();
    expect(res.status).toBe(503);
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    const body = await res.text();
    expect(JSON.parse(body)).toEqual({ ok: false });
    expect(body).not.toContain('secret-host');
  });

  it('returns 503 when DATABASE_URL is missing (getDb throws)', async () => {
    h.getDb = () => {
      throw new Error('DATABASE_URL is not set');
    };
    const res = await GET();
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ ok: false });
  });
});
