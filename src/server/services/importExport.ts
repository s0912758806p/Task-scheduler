// Board export / import (spec §7). Every function takes (db, userId, …); someone else's, unknown or
// non-UUID board → 404 NOT_FOUND.
// - exportBoard: v2 file of the board's non-deleted tasks, ordered by status column (todo,
//   in-progress, done) then position, so a v2 import (which uses file order) reproduces the board.
//   dependsOn only lists ids that are part of the file.
// - exportAccount: everything the user owns in one file (format 'task-scheduler-account' v1):
//   account { name, email, image? } plus one v2 board file per board in sidebar order (each entry
//   imports into a board as it is; a user with no board yet gets the default one, named for the
//   request's locale). No password hash, sessions or linked OAuth accounts.
// - importBoard: one transaction with the board row locked. The board's live tasks are soft-deleted
//   (their ids come back as `replaced`, for undo), the file's tasks are inserted with new ids,
//   positions per status column in file order (POSITION_STEP spacing), completedAt from the file
//   (a done task without one gets now). dependsOn is remapped by sourceId, unmapped ids are dropped
//   silently, edges that close a cycle are dropped with a { code: 'CYCLE_DROPPED', row } warning
//   (row is 1-based among the tasks that survived normalisation; see dropCycleEdges — one linear
//   pass, so a hostile file cannot make the check quadratic). Other boards are untouched.
// - Warnings in both results are ImportWarning objects (src/lib/importWarnings.ts), never text.
// - importLocal(db, userId, raw, timeZone, locale): old localStorage data in one transaction. If
//   the legacy data has a 'default' board and the user has exactly one board with no tasks at all
//   (deleted ones count), that board receives the 'default' tasks; every other legacy board
//   becomes a new board. A 'default' board the old data did not name is called
//   DEFAULT_BOARD_NAMES[locale] (the request's language).
// - More than MAX_IMPORT_TASKS raw rows → 413 TOO_MANY_TASKS (counted before normalisation);
//   more than MAX_LEGACY_BOARDS legacy boards → 413 TOO_MANY_BOARDS. Both imports check the
//   per-user task quota (services/quota.ts) and importLocal's new boards the board quota.
import { randomUUID } from 'node:crypto';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { Locale } from '@/lib/i18n/locale';
import type { ImportWarning } from '@/lib/importWarnings';
import { normalizeImportFile, normalizeLocalStorage, type ImportTask } from '@/lib/legacy';
import { POSITION_STEP } from '@/lib/position';
import type { Board, TaskStatus } from '@/lib/types';
import type { ExportAccountFile, ExportV2 } from '@/lib/validation';
import type { SessionUser } from '@/server/auth';
import type { DB } from '@/server/db';
import { boards, tasks } from '@/server/db/schema';
import { ApiError } from '@/server/errors';
import { DEFAULT_BOARD_NAMES, assertBoardOwned, createBoard, listBoards } from '@/server/services/boards';
import { assertTaskQuota } from '@/server/services/quota';
import { lockBoard, toApiTask, toDbStatus } from '@/server/services/tasks';

export const MAX_IMPORT_TASKS = 2000;

/**
 * Removes the dependency edges that close a cycle, in one O(rows + edges) pass. `edges[i]` lists
 * the row indexes row i depends on. Rows are walked depth-first in file order and each row's edges
 * in their own order; an edge back to a row still on the current path (or to itself) is dropped and
 * reported through onDrop(row) — once per dropped edge, in row order. Returns the kept edges.
 */
export function dropCycleEdges(edges: number[][], onDrop: (row: number) => void): number[][] {
  const kept = edges.map(() => [] as number[]);
  const dropped = edges.map(() => 0);
  const state = new Uint8Array(edges.length); // 0 unvisited, 1 on the current path, 2 finished
  for (let root = 0; root < edges.length; root++) {
    if (state[root] !== 0) continue;
    const stack: Array<[row: number, next: number]> = [[root, 0]];
    state[root] = 1;
    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      const [row, next] = top;
      if (next === edges[row].length) {
        state[row] = 2;
        stack.pop();
        continue;
      }
      top[1] = next + 1;
      const dep = edges[row][next];
      if (kept[row].includes(dep)) continue;
      if (state[dep] === 1) {
        dropped[row] += 1;
        continue;
      }
      kept[row].push(dep);
      if (state[dep] === 0) {
        state[dep] = 1;
        stack.push([dep, 0]);
      }
    }
  }
  dropped.forEach((n, row) => {
    for (let k = 0; k < n; k++) onDrop(row);
  });
  return kept;
}
const STATUS_ORDER: TaskStatus[] = ['todo', 'in-progress', 'done'];

type Result = { imported: string[]; replaced: string[]; warnings: ImportWarning[] };

export async function exportBoard(db: DB, userId: string, boardId: string): Promise<ExportV2> {
  await assertBoardOwned(db, userId, boardId);
  const [board] = await db.select().from(boards).where(eq(boards.id, boardId));
  const rows = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.boardId, boardId), eq(tasks.userId, userId), isNull(tasks.deletedAt)));
  return toBoardFile(board.name, rows, new Date().toISOString());
}

/**
 * Everything the user owns: account (name, email, image) plus one v2 board file per board. A user
 * with no board yet gets the default one, named for `locale` (the request's language).
 */
export async function exportAccount(db: DB, user: SessionUser, locale: Locale = 'zh-TW'): Promise<ExportAccountFile> {
  const list = await listBoards(db, user.id, locale);
  const rows = await db.select().from(tasks).where(and(eq(tasks.userId, user.id), isNull(tasks.deletedAt)));
  const byBoard = new Map<string, (typeof rows)[number][]>();
  for (const row of rows) byBoard.set(row.boardId, [...(byBoard.get(row.boardId) ?? []), row]);
  const exportedAt = new Date().toISOString();
  return {
    format: 'task-scheduler-account',
    version: 1,
    exportedAt,
    account: { name: user.name, email: user.email, ...(user.image ? { image: user.image } : {}) },
    boards: list.map((b) => toBoardFile(b.name, byBoard.get(b.id) ?? [], exportedAt)),
  };
}

/** v2 file for one board's live rows, ordered by status column then position. */
function toBoardFile(name: string, rows: Array<typeof tasks.$inferSelect>, exportedAt: string): ExportV2 {
  const list = rows.map(toApiTask);
  const ids = new Set(list.map((t) => t.id));
  list.sort(
    (x, y) =>
      STATUS_ORDER.indexOf(x.status) - STATUS_ORDER.indexOf(y.status) ||
      x.position - y.position ||
      x.createdAt.localeCompare(y.createdAt),
  );
  return {
    format: 'task-scheduler',
    version: 2,
    exportedAt,
    board: { name },
    tasks: list.map((t) => ({
      id: t.id,
      title: t.title,
      description: t.description ?? '',
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate,
      tags: t.tags,
      subtasks: t.subtasks,
      dependsOn: t.dependsOn.filter((d) => ids.has(d)),
      createdAt: t.createdAt,
      completedAt: t.completedAt,
      position: t.position,
    })),
  };
}

/** Raw row count of an import file (v2 `tasks` or legacy array); unrecognised shapes count 0. */
function rawTaskCount(file: unknown): number {
  if (Array.isArray(file)) return file.length;
  const t = (file as { tasks?: unknown } | null)?.tasks;
  return typeof file === 'object' && file !== null && Array.isArray(t) ? t.length : 0;
}

function assertWithinLimit(count: number): void {
  if (count > MAX_IMPORT_TASKS) {
    throw new ApiError(413, 'TOO_MANY_TASKS', `Too many tasks (at most ${MAX_IMPORT_TASKS.toLocaleString('en-US')} per import)`);
  }
}

/** Inserts normalised tasks into a locked board; the caller has cleared the board's live tasks. */
async function insertTasks(
  tx: DB,
  userId: string,
  boardId: string,
  list: ImportTask[],
  warnings: ImportWarning[],
): Promise<string[]> {
  const ids = list.map(() => randomUUID());
  const index = new Map(list.map((t, i) => [t.sourceId, i]));
  const edges = list.map((t) =>
    t.dependsOnSourceIds.map((src) => index.get(src)).filter((j): j is number => j !== undefined),
  );
  const kept = dropCycleEdges(edges, (row) => warnings.push({ code: 'CYCLE_DROPPED', row: row + 1 }));
  const dependsOnOf = kept.map((row) => row.map((j) => ids[j]));

  const next = new Map<TaskStatus, number>();
  const now = new Date();
  const values = list.map((t, i) => {
    const position = (next.get(t.status) ?? 0) + POSITION_STEP;
    next.set(t.status, position);
    return {
      id: ids[i],
      userId,
      boardId,
      title: t.title,
      description: t.description ?? '',
      status: toDbStatus(t.status),
      priority: t.priority,
      dueDate: t.dueDate,
      tags: t.tags,
      subtasks: t.subtasks,
      dependsOn: dependsOnOf[i],
      position,
      completedAt: t.status === 'done' ? (t.completedAt ? new Date(t.completedAt) : now) : null,
      createdAt: new Date(t.createdAt),
    };
  });
  if (values.length > 0) await tx.insert(tasks).values(values);
  return ids;
}

export async function importBoard(
  db: DB,
  userId: string,
  boardId: string,
  raw: unknown,
  timeZone: string,
): Promise<Result> {
  await assertBoardOwned(db, userId, boardId);
  assertWithinLimit(rawTaskCount(raw));
  const { tasks: list, warnings } = normalizeImportFile(raw, timeZone);
  return db.transaction(async (tx) => {
    await lockBoard(tx, boardId);
    await assertTaskQuota(tx, userId, list.length);
    const replaced = await tx
      .update(tasks)
      .set({ deletedAt: new Date() })
      .where(and(eq(tasks.boardId, boardId), eq(tasks.userId, userId), isNull(tasks.deletedAt)))
      .returning({ id: tasks.id });
    const imported = await insertTasks(tx, userId, boardId, list, warnings);
    return { imported, replaced: replaced.map((r) => r.id), warnings };
  });
}

export async function importLocal(
  db: DB,
  userId: string,
  raw: unknown,
  timeZone: string,
  locale: Locale = 'zh-TW',
): Promise<{ boards: Board[]; taskCount: number; warnings: ImportWarning[] }> {
  const { boards: bodyBoards, tasks: bodyTasks } = (raw ?? {}) as { boards?: unknown; tasks?: unknown };
  assertWithinLimit(Array.isArray(bodyTasks) ? bodyTasks.length : 0);
  const legacy = normalizeLocalStorage(
    { boards: bodyBoards, tasks: bodyTasks },
    timeZone,
    DEFAULT_BOARD_NAMES[locale],
  );

  const touched = await db.transaction(async (tx) => {
    // Serializes concurrent imports of the same user and the "one empty board" check below.
    const owned = await tx
      .select({ id: boards.id })
      .from(boards)
      .where(eq(boards.userId, userId))
      .for('update');
    await assertTaskQuota(
      tx,
      userId,
      legacy.boards.reduce((n, b) => n + legacy.tasksByBoard[b.sourceId].tasks.length, 0),
    );
    let reusable: string | null = null;
    if (owned.length === 1 && legacy.boards.some((b) => b.sourceId === 'default')) {
      const any = await tx
        .select({ id: tasks.id })
        .from(tasks)
        .where(inArray(tasks.boardId, [owned[0].id]))
        .limit(1);
      if (any.length === 0) reusable = owned[0].id;
    }

    const ids: string[] = [];
    const warnings: ImportWarning[] = [];
    let taskCount = 0;
    for (const b of legacy.boards) {
      const boardId =
        b.sourceId === 'default' && reusable !== null
          ? reusable
          : (await createBoard(tx, userId, { name: b.name })).id;
      await lockBoard(tx, boardId);
      const group = legacy.tasksByBoard[b.sourceId];
      warnings.push(...group.warnings);
      taskCount += (await insertTasks(tx, userId, boardId, group.tasks, warnings)).length;
      ids.push(boardId);
    }
    return { ids, taskCount, warnings };
  });

  const all = await listBoards(db, userId, locale);
  return {
    boards: all.filter((b) => touched.ids.includes(b.id)),
    taskCount: touched.taskCount,
    warnings: touched.warnings,
  };
}
