// Board business logic (spec §7). Every function takes (db, userId, …); a board that does not exist
// or belongs to someone else (or a non-UUID id) is ApiError 404 NOT_FOUND, never 403.
// listBoards(db, userId, locale) calls ensureDefaultBoard first (fallback if the sign-up hook
// failed), then returns the user's boards by position with openCount = non-deleted, non-done
// tasks. createBoard checks the per-user board quota (services/quota.ts) and appends at last
// position + POSITION_STEP. deleteBoard hard-deletes (tasks cascade) inside a transaction that
// locks the user's boards, and refuses the last board with 409 LAST_BOARD.
// ensureDefaultBoard(db, userId, locale) gives a user with no boards an empty board named
// DEFAULT_BOARD_NAMES[locale] (「我的看板」 / "My board"; locale defaults to zh-TW, callers pass the
// request's locale from localeFromHeaders) at position POSITION_STEP; users who already have any
// board are left untouched. Called from the Better Auth user-create hook so the first sign-in
// lands on a usable board (spec §8). The name is stored data: switching language later does not
// rename it.
import { and, asc, eq, sql } from 'drizzle-orm';
import type { z } from 'zod';
import type { Locale } from '@/lib/i18n/locale';
import { POSITION_STEP } from '@/lib/position';
import type { Board } from '@/lib/types';
import type { boardCreate, boardUpdate } from '@/lib/validation';
import { ApiError } from '@/server/errors';
import type { DB } from '@/server/db';
import { boards } from '@/server/db/schema';
import { assertBoardQuota } from '@/server/services/quota';

/** Name of the board created for a user who has none, by the request's language. */
export const DEFAULT_BOARD_NAMES: Record<Locale, string> = { 'zh-TW': '我的看板', en: 'My board' };

export async function ensureDefaultBoard(db: DB, userId: string, locale: Locale = 'zh-TW'): Promise<void> {
  const existing = await db
    .select({ id: boards.id })
    .from(boards)
    .where(eq(boards.userId, userId))
    .limit(1);
  if (existing.length > 0) return;
  await db.insert(boards).values({ userId, name: DEFAULT_BOARD_NAMES[locale], position: POSITION_STEP });
}

export type BoardCreateInput = z.infer<typeof boardCreate>;
export type BoardUpdateInput = z.infer<typeof boardUpdate>;

const notFound = () => new ApiError(404, 'NOT_FOUND', 'Board not found');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID_RE.test(s);

// Raw qualified names: drizzle drops the table qualifier of interpolated columns inside a select.
const openCount = sql<number>`(
  select count(*)::int from "tasks"
  where "tasks"."board_id" = "boards"."id" and "tasks"."deleted_at" is null and "tasks"."status" <> 'done'
)`;

function selectBoards(db: DB) {
  return db
    .select({
      id: boards.id,
      name: boards.name,
      position: boards.position,
      createdAt: boards.createdAt,
      openCount,
    })
    .from(boards);
}

type Row = Awaited<ReturnType<ReturnType<typeof selectBoards>['limit']>>[number];
const toBoard = (r: Row): Board => ({ ...r, createdAt: r.createdAt.toISOString() });

async function getOwned(db: DB, userId: string, id: string): Promise<Board> {
  if (!isUuid(id)) throw notFound();
  const [row] = await selectBoards(db)
    .where(and(eq(boards.id, id), eq(boards.userId, userId)))
    .limit(1);
  if (!row) throw notFound();
  return toBoard(row);
}

export async function assertBoardOwned(db: DB, userId: string, boardId: string): Promise<void> {
  if (!isUuid(boardId)) throw notFound();
  const [row] = await db
    .select({ id: boards.id })
    .from(boards)
    .where(and(eq(boards.id, boardId), eq(boards.userId, userId)))
    .limit(1);
  if (!row) throw notFound();
}

export async function listBoards(db: DB, userId: string, locale: Locale = 'zh-TW'): Promise<Board[]> {
  await ensureDefaultBoard(db, userId, locale);
  const rows = await selectBoards(db)
    .where(eq(boards.userId, userId))
    .orderBy(asc(boards.position), asc(boards.createdAt));
  return rows.map(toBoard);
}

export async function createBoard(db: DB, userId: string, input: BoardCreateInput): Promise<Board> {
  await assertBoardQuota(db, userId);
  const [last] = await db
    .select({ position: boards.position })
    .from(boards)
    .where(eq(boards.userId, userId))
    .orderBy(sql`${boards.position} desc`)
    .limit(1);
  const [row] = await db
    .insert(boards)
    .values({ userId, name: input.name, position: (last?.position ?? 0) + POSITION_STEP })
    .returning({ id: boards.id });
  return getOwned(db, userId, row.id);
}

export async function updateBoard(
  db: DB,
  userId: string,
  id: string,
  input: BoardUpdateInput,
): Promise<Board> {
  await assertBoardOwned(db, userId, id);
  const patch: { name?: string; position?: number } = {};
  if (input.name !== undefined) patch.name = input.name;
  if (input.position !== undefined) patch.position = input.position;
  await db
    .update(boards)
    .set(patch)
    .where(and(eq(boards.id, id), eq(boards.userId, userId)));
  return getOwned(db, userId, id);
}

export async function deleteBoard(db: DB, userId: string, id: string): Promise<void> {
  if (!isUuid(id)) throw notFound();
  await db.transaction(async (tx) => {
    // Lock the user's boards so two concurrent deletes cannot both pass the "not last" check.
    const owned = await tx
      .select({ id: boards.id })
      .from(boards)
      .where(eq(boards.userId, userId))
      .for('update');
    if (!owned.some((b) => b.id === id)) throw notFound();
    if (owned.length <= 1) throw new ApiError(409, 'LAST_BOARD', 'Cannot delete the last board');
    await tx.delete(boards).where(and(eq(boards.id, id), eq(boards.userId, userId)));
  });
}
