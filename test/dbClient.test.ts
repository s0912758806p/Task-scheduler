// getDb(): one lazily created postgres-js client per process. `prepare: false` is required by
// Supabase's transaction pooler (port 6543), which production uses; without it the app would only
// break in production, so it is pinned here.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  postgres: vi.fn<(...args: unknown[]) => object>(() => ({ fakeClient: true })),
  drizzle: vi.fn<(...args: unknown[]) => object>(() => ({ fakeDb: true })),
}));
vi.mock('postgres', () => ({ default: h.postgres }));
vi.mock('drizzle-orm/postgres-js', () => ({ drizzle: h.drizzle }));

describe('getDb', () => {
  beforeEach(() => {
    vi.resetModules();
    h.postgres.mockClear();
    h.drizzle.mockClear();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('creates the client with prepare: false and max 5 for the transaction pooler', async () => {
    vi.stubEnv('DATABASE_URL', 'postgres://u:p@localhost:5432/db');
    const { getDb } = await import('@/server/db');
    getDb();
    expect(h.postgres).toHaveBeenCalledWith('postgres://u:p@localhost:5432/db', { prepare: false, max: 5 });
    expect(h.drizzle).toHaveBeenCalledWith({ fakeClient: true }, expect.objectContaining({ schema: expect.any(Object) }));
  });

  it('requires TLS for a cloud database', async () => {
    vi.stubEnv('DATABASE_URL', 'postgres://u:p@aws-0-x.pooler.supabase.com:6543/postgres');
    const { getDb } = await import('@/server/db');
    getDb();
    expect(h.postgres).toHaveBeenCalledWith(
      'postgres://u:p@aws-0-x.pooler.supabase.com:6543/postgres?sslmode=require',
      { prepare: false, max: 5 },
    );
  });

  it('reuses one client across calls', async () => {
    vi.stubEnv('DATABASE_URL', 'postgres://u:p@localhost:5432/db');
    const { getDb } = await import('@/server/db');
    expect(getDb()).toBe(getDb());
    expect(h.postgres).toHaveBeenCalledTimes(1);
  });

  it('throws when DATABASE_URL is not set', async () => {
    vi.stubEnv('DATABASE_URL', '');
    const { getDb } = await import('@/server/db');
    expect(() => getDb()).toThrow('DATABASE_URL is not set');
    expect(h.postgres).not.toHaveBeenCalled();
  });

  it('importing the module neither throws nor connects', async () => {
    vi.stubEnv('DATABASE_URL', '');
    await expect(import('@/server/db')).resolves.toBeDefined();
    expect(h.postgres).not.toHaveBeenCalled();
  });
});
