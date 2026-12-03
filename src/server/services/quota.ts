// Per-user storage quotas, so one account cannot grow the database without bound.
// - assertBoardQuota(db, userId, adding): more than MAX_BOARDS_PER_USER boards after adding →
//   409 BOARD_LIMIT_REACHED. Called by createBoard (and so by the legacy import, per board).
// - assertTaskQuota(db, userId, adding): first purges the user's tasks soft-deleted more than
//   TRASH_RETENTION_MS ago (they can no longer be restored), then counts every remaining task row
//   — live and soft-deleted, since soft-deleted rows still take space — and throws 409
//   TASK_LIMIT_REACHED if adding would pass MAX_TASK_ROWS_PER_USER. Called by createTask and both
//   imports. Counts are read without a lock, so concurrent requests can overshoot slightly.
import { and, count, eq, isNotNull, lt } from 'drizzle-orm';
import type { DB } from '@/server/db';
import { boards, tasks } from '@/server/db/schema';
import { ApiError } from '@/server/errors';

export const MAX_BOARDS_PER_USER = 100;
export const MAX_TASK_ROWS_PER_USER = 20_000;
export const TRASH_RETENTION_MS = 24 * 60 * 60 * 1000;

export async function assertBoardQuota(db: DB, userId: string, adding = 1): Promise<void> {
  const [row] = await db.select({ n: count() }).from(boards).where(eq(boards.userId, userId));
  if (row.n + adding > MAX_BOARDS_PER_USER) {
    throw new ApiError(409, 'BOARD_LIMIT_REACHED', `Board limit reached (${MAX_BOARDS_PER_USER} per account)`);
  }
}

export async function purgeOldDeletedTasks(db: DB, userId: string, now = Date.now()): Promise<void> {
  await db
    .delete(tasks)
    .where(
      and(
        eq(tasks.userId, userId),
        isNotNull(tasks.deletedAt),
        lt(tasks.deletedAt, new Date(now - TRASH_RETENTION_MS)),
      ),
    );
}

export async function assertTaskQuota(db: DB, userId: string, adding: number): Promise<void> {
  await purgeOldDeletedTasks(db, userId);
  const [row] = await db.select({ n: count() }).from(tasks).where(eq(tasks.userId, userId));
  if (row.n + adding > MAX_TASK_ROWS_PER_USER) {
    throw new ApiError(
      409,
      'TASK_LIMIT_REACHED',
      `Task limit reached (${MAX_TASK_ROWS_PER_USER.toLocaleString('en-US')} per account, including tasks deleted in the last 24 hours)`,
    );
  }
}
