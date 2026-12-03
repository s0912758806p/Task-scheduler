// Per-user rate limits for the app's own API routes (Better Auth only limits /api/auth/*).
// - limitUser(db, userId, bucket): fixed window counter in the rate_limit table under the key
//   "user:<userId>|<bucket>" (Better Auth's own keys are "<ip>|<path>", so they never collide; for
//   these keys last_request holds the window start). Over the limit → 429 RATE_LIMITED with a
//   Retry-After header (seconds until the window resets) and details.retryAfter.
// - requireWriter(bucket): requireUser() + limitUser() — used by every POST / PATCH / DELETE route.
import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import { requireUser, type SessionUser } from '@/server/auth';
import { getDb, type DB } from '@/server/db';
import { rateLimit } from '@/server/db/schema';
import { ApiError } from '@/server/errors';

export const USER_LIMITS = {
  /** Ordinary writes: create / edit / move / delete boards and tasks. */
  write: { max: 120, windowMs: 60_000 },
  /** Board import and legacy import (each can insert up to 2,000 tasks). */
  import: { max: 5, windowMs: 60_000 },
} as const;

export type LimitBucket = keyof typeof USER_LIMITS;

export async function limitUser(db: DB, userId: string, bucket: LimitBucket, now = Date.now()): Promise<void> {
  const { max, windowMs } = USER_LIMITS[bucket];
  const expired = sql`${rateLimit.lastRequest} <= ${now - windowMs}`;
  const [row] = await db
    .insert(rateLimit)
    .values({ id: randomUUID(), key: `user:${userId}|${bucket}`, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${expired} then 1 else ${rateLimit.count} + 1 end`,
        lastRequest: sql`case when ${expired} then ${now} else ${rateLimit.lastRequest} end`,
      },
    })
    .returning({ count: rateLimit.count, windowStart: rateLimit.lastRequest });
  if (row.count > max) {
    const retryAfter = Math.max(1, Math.ceil((row.windowStart + windowMs - now) / 1000));
    throw new ApiError(429, 'RATE_LIMITED', 'Too many requests, try again later', { retryAfter }, {
      'Retry-After': String(retryAfter),
    });
  }
}

export async function requireWriter(bucket: LimitBucket = 'write'): Promise<SessionUser> {
  const user = await requireUser();
  await limitUser(getDb(), user.id, bucket);
  return user;
}
