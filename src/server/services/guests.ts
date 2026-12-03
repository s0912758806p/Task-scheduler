// One-click trial ("guest") accounts — Better Auth's anonymous plugin, see src/server/auth.ts.
// - GUEST_TTL_MS: a guest account lives 24 hours.
// - purgeExpiredGuests(db, now): deletes guest users created more than GUEST_TTL_MS ago; their
//   sessions, boards and tasks go with them (ON DELETE CASCADE). Called each time a new guest is
//   created, so no scheduler is needed. Returns how many were deleted.
import { and, eq, lt } from 'drizzle-orm';
import type { DB } from '@/server/db';
import { user } from '@/server/db/schema';

export const GUEST_TTL_MS = 24 * 60 * 60 * 1000;
export const GUEST_NAME = '訪客';

export async function purgeExpiredGuests(db: DB, now = Date.now()): Promise<number> {
  const gone = await db
    .delete(user)
    .where(and(eq(user.isAnonymous, true), lt(user.createdAt, new Date(now - GUEST_TTL_MS))))
    .returning({ id: user.id });
  return gone.length;
}
