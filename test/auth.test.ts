import { randomUUID } from 'node:crypto';
import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildAuthOptions, getEnabledSocialProviders, normalizeUserName } from '@/server/auth';
import type { DB } from '@/server/db';
import { account as accountTable, boards, rateLimit, session as sessionTable, user as userTable } from '@/server/db/schema';
import { ensureDefaultBoard } from '@/server/services/boards';
import { GUEST_TTL_MS, purgeExpiredGuests } from '@/server/services/guests';
import { safeNextPath } from '@/lib/nextPath';
import { closeTestDb, createTestDb, seedUser } from './helpers/db';

const baseEnv = {
  BETTER_AUTH_SECRET: 'test-secret-test-secret-test-secret-123',
  BETTER_AUTH_URL: 'http://localhost:3000',
  GITHUB_CLIENT_ID: 'gh-id',
  GITHUB_CLIENT_SECRET: 'gh-secret',
  GOOGLE_CLIENT_ID: 'g-id',
  GOOGLE_CLIENT_SECRET: 'g-secret',
} as const;

// One PGlite database for the file: building it takes ~2 s, and every test below works on its own
// freshly created user, so tests cannot see each other's rows.
let db: DB;
beforeAll(async () => {
  db = await createTestDb();
});
afterAll(async () => {
  await closeTestDb(db);
});

describe('buildAuthOptions', () => {
  it('enables email/password in every environment with the spec limits', () => {
    for (const NODE_ENV of ['production', 'development', 'test'] as const) {
      expect(buildAuthOptions({ ...baseEnv, NODE_ENV }, db).emailAndPassword).toMatchObject({
        enabled: true,
        minPasswordLength: 8,
        maxPasswordLength: 128,
        autoSignIn: true,
        requireEmailVerification: false,
      });
    }
  });

  it('rate limits in the database outside tests, with stricter sign-in / sign-up rules', () => {
    const rl = buildAuthOptions({ ...baseEnv, NODE_ENV: 'production' }, db).rateLimit;
    expect(rl).toMatchObject({ enabled: true, storage: 'database', window: 60, max: 100 });
    expect(rl?.customRules?.['/sign-in/email']).toEqual({ window: 60, max: 5 });
    expect(rl?.customRules?.['/sign-up/email']).toEqual({ window: 60, max: 3 });
    expect(rl?.customRules?.['/sign-in/anonymous']).toEqual({ window: 60, max: 3 });
    expect(buildAuthOptions({ ...baseEnv, NODE_ENV: 'test' }, db).rateLimit?.enabled).toBe(false);
  });

  it('links accounts only on verified emails: linking on, no trusted providers', () => {
    const linking = buildAuthOptions({ ...baseEnv, NODE_ENV: 'production' }, db).account
      ?.accountLinking;
    expect(linking?.enabled).toBe(true);
    // A trusted provider bypasses its own email_verified check, so none may be listed.
    expect(linking?.trustedProviders).toBeUndefined();
    // Default (true) also requires the existing user's email to be verified; never override it.
    expect(linking?.requireLocalEmailVerified).toBeUndefined();
  });

  it('reads the OAuth credentials, secret and base URL from the given env', () => {
    const options = buildAuthOptions({ ...baseEnv, NODE_ENV: 'production' }, db);
    expect(options.socialProviders?.github).toMatchObject({
      clientId: 'gh-id',
      clientSecret: 'gh-secret',
    });
    expect(options.socialProviders?.google).toMatchObject({
      clientId: 'g-id',
      clientSecret: 'g-secret',
    });
    expect(options.secret).toBe(baseEnv.BETTER_AUTH_SECRET);
    expect(options.baseURL).toBe(baseEnv.BETTER_AUTH_URL);
  });

  it('creates the default board when Better Auth creates a user', async () => {
    const auth = betterAuth(buildAuthOptions({ ...baseEnv, NODE_ENV: 'test' }, db));
    const { user } = await auth.api.signUpEmail({
      body: { name: 'E2E', email: 'e2e@example.test', password: 'correct-horse-battery' },
    });

    const rows = await db.select().from(boards).where(eq(boards.userId, user.id));
    expect(rows.map((b) => [b.name, b.position])).toEqual([['我的看板', 1024]]);
  });
});

describe('one-click trial (anonymous plugin)', () => {
  const HOUR = 60 * 60 * 1000;
  // buildAuthOptions returns the widened BetterAuthOptions, so the plugin's endpoint is typed here.
  type GuestUser = { id: string };
  type GuestApi = {
    signInAnonymous(): Promise<{ user: GuestUser }>;
    signInAnonymous(o: { returnHeaders: true }): Promise<{ headers: Headers; response: { user: GuestUser } }>;
    signInAnonymous(o: { headers: Headers }): Promise<{ user: GuestUser }>;
  };
  const auth = () => {
    const a = betterAuth(buildAuthOptions({ ...baseEnv, NODE_ENV: 'test' }, db));
    return { api: a.api as unknown as GuestApi & typeof a.api };
  };

  /** A user row created `ageMs` ago. */
  async function userAged(ageMs: number, isAnonymous: boolean): Promise<string> {
    const id = randomUUID();
    await db.insert(userTable).values({
      id,
      name: '訪客',
      email: `${id}@guest.invalid`,
      isAnonymous,
      createdAt: new Date(Date.now() - ageMs),
    });
    return id;
  }
  const exists = async (id: string) =>
    (await db.select({ id: userTable.id }).from(userTable).where(eq(userTable.id, id))).length === 1;

  it('creates a guest named 訪客 with a placeholder email and 我的看板', async () => {
    const { user } = await auth().api.signInAnonymous();
    const [row] = await db.select().from(userTable).where(eq(userTable.id, user.id));
    expect(row).toMatchObject({ name: '訪客', isAnonymous: true });
    expect(row.email.endsWith('@guest.invalid')).toBe(true);
    const owned = await db.select().from(boards).where(eq(boards.userId, user.id));
    expect(owned.map((b) => b.name)).toEqual(['我的看板']);
  });

  it('gives an English-speaking guest a board named My board (name stays 訪客)', async () => {
    const { user } = await auth().api.signInAnonymous({ headers: new Headers({ 'accept-language': 'en-US' }) });
    const [row] = await db.select().from(userTable).where(eq(userTable.id, user.id));
    expect(row.name).toBe('訪客');
    const owned = await db.select().from(boards).where(eq(boards.userId, user.id));
    expect(owned.map((b) => b.name)).toEqual(['My board']);
  });

  it('a new guest deletes guests older than 24 h (with their boards), keeps younger guests and real users', async () => {
    const expired = await userAged(GUEST_TTL_MS + HOUR, true);
    await ensureDefaultBoard(db, expired);
    const young = await userAged(GUEST_TTL_MS - HOUR, true);
    const oldRealUser = await userAged(30 * 24 * HOUR, false);

    await auth().api.signInAnonymous();

    expect(await exists(expired)).toBe(false);
    expect(await db.select().from(boards).where(eq(boards.userId, expired))).toEqual([]);
    expect(await exists(young)).toBe(true);
    expect(await exists(oldRealUser)).toBe(true);
  });

  it('purgeExpiredGuests uses the given clock and returns how many it deleted', async () => {
    const id = await userAged(0, true);
    // Other tests' guests share this database, so only this user's fate is asserted exactly.
    await purgeExpiredGuests(db, Date.now() + GUEST_TTL_MS - HOUR);
    expect(await exists(id)).toBe(true);
    expect(await purgeExpiredGuests(db, Date.now() + GUEST_TTL_MS + HOUR)).toBeGreaterThanOrEqual(1);
    expect(await exists(id)).toBe(false);
  });

  it('signing up for real from a guest session deletes the guest account', async () => {
    const a = auth();
    const guest = await a.api.signInAnonymous({ returnHeaders: true });
    const cookie = (guest.headers.get('set-cookie') ?? '')
      .split(/,(?=\s*[\w.-]+=)/)
      .map((c: string) => c.split(';')[0].trim())
      .join('; ');
    await a.api.signUpEmail({
      body: { name: '正式', email: `${randomUUID()}@example.test`, password: 'correct-horse-battery' },
      headers: new Headers({ cookie }),
    });
    expect(await exists(guest.response.user.id)).toBe(false);
  });
});

describe('getEnabledSocialProviders', () => {
  it.each([
    [
      {
        GITHUB_CLIENT_ID: 'a',
        GITHUB_CLIENT_SECRET: 'b',
        GOOGLE_CLIENT_ID: 'c',
        GOOGLE_CLIENT_SECRET: 'd',
      },
      ['github', 'google'],
    ],
    [{ GOOGLE_CLIENT_ID: 'c', GOOGLE_CLIENT_SECRET: 'd' }, ['google']],
    [{}, []],
    [{ GITHUB_CLIENT_ID: 'a', GITHUB_CLIENT_SECRET: '' }, []],
    [{ GITHUB_CLIENT_ID: 'a' }, []],
  ])('%j → %j', (env, expected) => {
    expect(getEnabledSocialProviders(env as NodeJS.ProcessEnv)).toEqual(expected);
    expect(
      Object.keys(
        buildAuthOptions({ ...env, NODE_ENV: 'test' } as NodeJS.ProcessEnv, db).socialProviders ??
          {},
      ),
    ).toEqual(expected);
  });
});

/** Awaits a promise that must reject with a Better Auth APIError and returns that error. */
async function apiError(promise: Promise<unknown>): Promise<APIError> {
  const error = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(APIError);
  return error as APIError;
}

describe('email/password (Better Auth on PGlite)', () => {
  const password = 'correct-horse-battery';
  const newAuth = () => betterAuth(buildAuthOptions({ ...baseEnv, NODE_ENV: 'test' }, db));
  const uniqueEmail = () => `pw-${randomUUID()}@example.test`;

  it('signs up an unverified user who gets 我的看板', async () => {
    const { user } = await newAuth().api.signUpEmail({
      body: { name: '小明', email: uniqueEmail(), password },
    });

    // Unverified, so a later GitHub/Google sign-in with this email is never merged into it
    // (requireLocalEmailVerified stays at its default; see the linking test above).
    expect(user.emailVerified).toBe(false);
    const rows = await db.select().from(boards).where(eq(boards.userId, user.id));
    expect(rows.map((b) => [b.name, b.position])).toEqual([['我的看板', 1024]]);
  });

  it('names the new board after the sign-up request language (lang cookie, else 我的看板)', async () => {
    const auth = newAuth();
    const en = await auth.api.signUpEmail({
      body: { name: 'Amy', email: uniqueEmail(), password },
      headers: new Headers({ cookie: 'lang=en' }),
    });
    const zh = await auth.api.signUpEmail({ body: { name: '小明', email: uniqueEmail(), password } });
    const names = async (id: string) =>
      (await db.select().from(boards).where(eq(boards.userId, id))).map((b) => b.name);
    expect(await names(en.user.id)).toEqual(['My board']);
    expect(await names(zh.user.id)).toEqual(['我的看板']);
  });

  it('rejects a second sign-up with the same email', async () => {
    const auth = newAuth();
    const email = uniqueEmail();
    await auth.api.signUpEmail({ body: { name: 'A', email, password } });

    const error = await apiError(auth.api.signUpEmail({ body: { name: 'B', email, password } }));
    expect(error.body?.code).toMatch(/^USER_ALREADY_EXISTS/);
  });

  it('gives the same error for a wrong password and an unknown email', async () => {
    const auth = newAuth();
    const email = uniqueEmail();
    await auth.api.signUpEmail({ body: { name: 'A', email, password } });

    const wrongPassword = await apiError(
      auth.api.signInEmail({ body: { email, password: 'not-the-password' } }),
    );
    const unknownEmail = await apiError(
      auth.api.signInEmail({ body: { email: uniqueEmail(), password } }),
    );
    expect(wrongPassword.body?.code).toBe('INVALID_EMAIL_OR_PASSWORD');
    expect(unknownEmail.body?.code).toBe('INVALID_EMAIL_OR_PASSWORD');
  });

  it('rejects passwords of 7 and 129 characters', async () => {
    const auth = newAuth();
    const tooShort = await apiError(
      auth.api.signUpEmail({ body: { name: 'A', email: uniqueEmail(), password: 'x'.repeat(7) } }),
    );
    const tooLong = await apiError(
      auth.api.signUpEmail({
        body: { name: 'A', email: uniqueEmail(), password: 'x'.repeat(129) },
      }),
    );
    expect(tooShort.body?.code).toBe('PASSWORD_TOO_SHORT');
    expect(tooLong.body?.code).toBe('PASSWORD_TOO_LONG');
  });

  it('matches email case-insensitively', async () => {
    const auth = newAuth();
    const id = randomUUID();
    await auth.api.signUpEmail({
      body: { name: 'A', email: `Mixed-${id}@Example.test`, password },
    });

    const { user } = await auth.api.signInEmail({
      body: { email: `mixed-${id}@example.test`, password },
    });
    expect(user.email).toBe(`mixed-${id}@example.test`);
  });

  it('rejects blank or over-60-character names on the server', async () => {
    const auth = newAuth();
    for (const name of ['   ', 'x'.repeat(61)]) {
      const email = uniqueEmail();
      const error = await apiError(auth.api.signUpEmail({ body: { name, email, password } }));
      expect(error.statusCode).toBe(400);
      expect(error.body?.code).toBe('INVALID_NAME');
      expect(await db.select().from(userTable).where(eq(userTable.email, email))).toEqual([]);
    }

    const { user } = await auth.api.signUpEmail({
      body: { name: '  小明  ', email: uniqueEmail(), password },
    });
    const [row] = await db.select().from(userTable).where(eq(userTable.id, user.id));
    expect(row?.name).toBe('小明');
  });

  it('ignores the image a sign-up sends: it is stored as null', async () => {
    const { user } = await newAuth().api.signUpEmail({
      body: {
        name: '小明',
        email: uniqueEmail(),
        password,
        image: `https://example.test/${'x'.repeat(100 * 1024)}`,
      },
    });
    const [row] = await db.select().from(userTable).where(eq(userTable.id, user.id));
    expect(row?.image).toBeNull();
  });

  it('rejects emails over 254 characters, accepts 254', async () => {
    const auth = newAuth();
    const domain = '@example.test';
    const long = `${randomUUID()}${'a'.repeat(255 - 36 - domain.length)}${domain}`;
    expect(long).toHaveLength(255);
    const error = await apiError(auth.api.signUpEmail({ body: { name: 'A', email: long, password } }));
    expect(error.statusCode).toBe(400);
    expect(error.body?.code).toBe('INVALID_EMAIL');
    expect(error.body?.message).toBe('Invalid email');
    expect(await db.select().from(userTable).where(eq(userTable.email, long))).toEqual([]);

    const ok = `${randomUUID()}${'a'.repeat(254 - 36 - domain.length)}${domain}`;
    expect(ok).toHaveLength(254);
    const { user } = await auth.api.signUpEmail({ body: { name: 'A', email: ok, password } });
    expect(user.email).toBe(ok);
  });

  it('normalizeUserName trims, rejects bad email sign-up names, repairs OAuth names', () => {
    const e = 'amy@example.test';
    expect(normalizeUserName('  小明 ', e, true)).toBe('小明');
    expect(normalizeUserName('', e, true)).toBeNull();
    expect(normalizeUserName('x'.repeat(61), e, true)).toBeNull();
    expect(normalizeUserName('x'.repeat(61), e, false)).toBe('x'.repeat(60));
    expect(normalizeUserName('  ', 'amy@example.test', false)).toBe('amy');
  });
});

describe('profile updates (user.update.before)', () => {
  const password = 'correct-horse-battery';
  const newAuth = () => betterAuth(buildAuthOptions({ ...baseEnv, NODE_ENV: 'test' }, db));
  type Auth = ReturnType<typeof newAuth>;

  /** Signs up a fresh user and returns its id plus the session cookie header. */
  async function signedUp(auth: Auth) {
    const { headers, response } = await auth.api.signUpEmail({
      body: { name: '原本', email: `upd-${randomUUID()}@example.test`, password },
      returnHeaders: true,
    });
    const cookie = headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ');
    return { id: response.user.id, headers: new Headers({ cookie }) };
  }
  const row = async (id: string) =>
    (await db.select().from(userTable).where(eq(userTable.id, id)))[0];

  it('rejects a blank or 61-character name with 400 and keeps the old one', async () => {
    const auth = newAuth();
    const { id, headers } = await signedUp(auth);
    for (const name of ['x'.repeat(61), '   ']) {
      const error = await apiError(auth.api.updateUser({ body: { name }, headers }));
      expect(error.statusCode).toBe(400);
      expect(error.body?.code).toBe('INVALID_NAME');
    }
    expect((await row(id))?.name).toBe('原本');
  });

  it('stores the trimmed name', async () => {
    const auth = newAuth();
    const { id, headers } = await signedUp(auth);
    await auth.api.updateUser({ body: { name: '  新名字 ' }, headers });
    expect((await row(id))?.name).toBe('新名字');
  });

  it('accepts only https image URLs up to 2048 characters (or null)', async () => {
    const auth = newAuth();
    const { id, headers } = await signedUp(auth);
    const tooLong = `https://example.test/${'x'.repeat(2048)}`;
    for (const image of ['javascript:alert(1)', 'http://example.test/a.png', tooLong]) {
      const error = await apiError(auth.api.updateUser({ body: { image }, headers }));
      expect(error.statusCode).toBe(400);
      expect(error.body?.code).toBe('INVALID_IMAGE');
    }
    expect((await row(id))?.image).toBeNull();

    const ok = `https://example.test/${'x'.repeat(2048 - 'https://example.test/'.length)}`;
    expect(ok).toHaveLength(2048);
    await auth.api.updateUser({ body: { image: ok }, headers });
    expect((await row(id))?.image).toBe(ok);
    await auth.api.updateUser({ body: { image: null }, headers });
    expect((await row(id))?.image).toBeNull();
  });

  it('never rejects updates outside /update-user (OAuth sign-in): repairs or drops instead', async () => {
    const auth = newAuth();
    const { id } = await signedUp(auth);
    const { internalAdapter } = await auth.$context;
    // No endpoint context here, like Better Auth's own writes during an OAuth callback.
    await internalAdapter.updateUser(id, { name: 'y'.repeat(61) });
    expect((await row(id))?.name).toBe('y'.repeat(60));
    await internalAdapter.updateUser(id, { name: '   ', image: 'javascript:alert(1)' });
    expect(await row(id)).toMatchObject({ name: 'y'.repeat(60), image: null });

    const before = buildAuthOptions({ ...baseEnv, NODE_ENV: 'test' }, db).databaseHooks?.user
      ?.update?.before;
    const ctx = { path: '/callback/github' } as Parameters<NonNullable<typeof before>>[1];
    await expect(before?.({ name: ` ${'z'.repeat(70)} ` }, ctx)).resolves.toEqual({
      data: { name: 'z'.repeat(60) },
    });
  });
});

describe('deleting an account (/delete-user)', () => {
  const password = 'correct-horse-battery';
  const newAuth = () => betterAuth(buildAuthOptions({ ...baseEnv, NODE_ENV: 'test' }, db));
  type Auth = ReturnType<typeof newAuth>;

  async function signedUp(auth: Auth) {
    const { headers, response } = await auth.api.signUpEmail({
      body: { name: '要刪除', email: `del-${randomUUID()}@example.test`, password },
      returnHeaders: true,
    });
    const cookie = headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ');
    return { id: response.user.id, headers: new Headers({ cookie }) };
  }
  const exists = async (id: string) =>
    (await db.select({ id: userTable.id }).from(userTable).where(eq(userTable.id, id))).length === 1;

  it('is enabled', () => {
    expect(buildAuthOptions({ ...baseEnv, NODE_ENV: 'production' }, db).user?.deleteUser?.enabled).toBe(true);
  });

  it('an account with a password must send it: none → PASSWORD_REQUIRED, wrong → INVALID_PASSWORD', async () => {
    const auth = newAuth();
    const { id, headers } = await signedUp(auth);

    const missing = await apiError(auth.api.deleteUser({ body: {}, headers }));
    expect(missing.statusCode).toBe(400);
    expect(missing.body?.code).toBe('PASSWORD_REQUIRED');
    const wrong = await apiError(auth.api.deleteUser({ body: { password: 'not-the-password' }, headers }));
    expect(wrong.body?.code).toBe('INVALID_PASSWORD');
    expect(await exists(id)).toBe(true);
  });

  it('the right password deletes the user, its boards and its own rate-limit rows only', async () => {
    const auth = newAuth();
    const { id, headers } = await signedUp(auth);
    const other = await seedUser(db);
    const now = Date.now();
    await db.insert(rateLimit).values([
      { id: randomUUID(), key: `user:${id}|write`, count: 1, lastRequest: now },
      { id: randomUUID(), key: `user:${other.id}|write`, count: 1, lastRequest: now },
    ]);

    await auth.api.deleteUser({ body: { password }, headers });

    expect(await exists(id)).toBe(false);
    expect(await db.select().from(boards).where(eq(boards.userId, id))).toEqual([]);
    expect(await db.select().from(sessionTable).where(eq(sessionTable.userId, id))).toEqual([]);
    const keys = (await db.select({ key: rateLimit.key }).from(rateLimit)).map((r) => r.key);
    expect(keys).not.toContain(`user:${id}|write`);
    expect(keys).toContain(`user:${other.id}|write`);
  });

  it('an account without a password (GitHub/Google only) needs a session under a day old', async () => {
    const auth = newAuth();
    const stale = await signedUp(auth);
    await db.delete(accountTable).where(eq(accountTable.userId, stale.id)); // as if OAuth-only
    await db
      .update(sessionTable)
      .set({ createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) })
      .where(eq(sessionTable.userId, stale.id));
    const error = await apiError(auth.api.deleteUser({ body: {}, headers: stale.headers }));
    expect(error.body?.code).toBe('SESSION_EXPIRED');
    expect(await exists(stale.id)).toBe(true);

    const fresh = await signedUp(auth);
    await db.delete(accountTable).where(eq(accountTable.userId, fresh.id));
    await auth.api.deleteUser({ body: {}, headers: fresh.headers });
    expect(await exists(fresh.id)).toBe(false);
  });
});

describe('rate limiting (HTTP handler)', () => {
  const origin = 'http://localhost:3000';
  const auth = () => betterAuth(buildAuthOptions({ ...baseEnv, NODE_ENV: 'production' }, db));
  const post = (path: string, ip: string, body: Record<string, string>) =>
    auth().handler(
      new Request(`${origin}/api/auth${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin, 'x-forwarded-for': ip },
        body: JSON.stringify(body),
      }),
    );
  // Unknown email: every attempt that gets through is a 401 INVALID_EMAIL_OR_PASSWORD.
  const signIn = (ip: string) =>
    post('/sign-in/email', ip, {
      email: `nobody-${randomUUID()}@example.test`,
      password: 'whatever-pw',
    });

  it('locks one IP after 5 sign-in attempts in 60 s; another IP is still let through', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 5; i++) statuses.push((await signIn('203.0.113.7')).status);
    expect(statuses).toEqual([401, 401, 401, 401, 401]);

    const locked = await signIn('203.0.113.7');
    expect(locked.status).toBe(429);
    expect(locked.headers.get('X-Retry-After')).toMatch(/^[1-9]\d*$/);

    const rows = await db.select().from(rateLimit);
    expect(rows.some((r) => r.key.includes('203.0.113.7'))).toBe(true);

    // Checked while 203.0.113.7 is locked, so this cannot pass just because nothing is locked.
    expect((await signIn('203.0.113.8')).status).toBe(401);
  });

  it('allows 3 sign-ups per IP per 60 s', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      const res = await post('/sign-up/email', '203.0.113.9', {
        name: '小明',
        email: `rl-${randomUUID()}@example.test`,
        password: 'correct-horse-battery',
      });
      statuses.push(res.status);
    }
    expect(statuses).toEqual([200, 200, 200, 429]);
  });
});

describe('ensureDefaultBoard', () => {
  it('creates exactly one 我的看板 even when called twice', async () => {
    const u = await seedUser(db);
    await ensureDefaultBoard(db, u.id);
    await ensureDefaultBoard(db, u.id);

    const rows = await db.select().from(boards).where(eq(boards.userId, u.id));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ name: '我的看板', position: 1024 });
  });

  it('leaves a user who already has boards untouched', async () => {
    const u = await seedUser(db);
    await db.insert(boards).values({ userId: u.id, name: '工作', position: 1 });
    await ensureDefaultBoard(db, u.id);

    const rows = await db.select().from(boards).where(eq(boards.userId, u.id));
    expect(rows.map((b) => b.name)).toEqual(['工作']);
  });
});

describe('safeNextPath', () => {
  it('keeps same-origin relative paths including query', () => {
    expect(safeNextPath('/b/123?task=abc')).toBe('/b/123?task=abc');
  });

  it.each([
    [null],
    [undefined],
    [''],
    ['focus'],
    ['//evil.example'],
    ['/\\evil.example'],
    ['https://evil.example/'],
    ['/\t/evil.example'],
    ['/a\\b'],
    ['/%2F%2Fevil.example'],
    ['/%5cevil'],
    ['/\n/evil.example'],
  ])('falls back to /focus for %j', (raw) => {
    expect(safeNextPath(raw)).toBe('/focus');
  });
});
