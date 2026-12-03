// zod schemas for the API handlers (forms reuse the limits and cleaners). Strings are trimmed
// before length checks; titles have newlines collapsed to spaces; tags are trimmed, de-duplicated
// and bounded. Custom issue messages are short English: they only reach API consumers (400
// VALIDATION_ERROR details) and logs — the UI never shows them.
// taskUpdate.position may be null (server renumbers the column and inserts after `insertAfterId`,
// which is accepted only together with position: null).
import { z } from 'zod';

export const TITLE_MAX = 200;
export const DESCRIPTION_MAX = 5000;
export const BOARD_NAME_MAX = 60;
export const TAG_MAX_LEN = 30;
export const TAGS_MAX = 20;
export const SUBTASKS_MAX = 50;
export const DEPENDS_ON_MAX = 50;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** True for a real calendar date written as YYYY-MM-DD. */
export function isISODate(s: unknown): s is string {
  if (typeof s !== 'string' || !DATE_RE.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Newlines to spaces, trimmed. */
export function cleanTitle(s: string): string {
  return s.replace(/\s*[\r\n]+\s*/g, ' ').trim();
}

/** Trim, drop empties, de-duplicate (order kept). Length limits are checked by the caller. */
export function cleanTags(tags: string[]): string[] {
  const seen = new Set<string>();
  for (const t of tags) {
    const v = t.trim();
    if (v) seen.add(v);
  }
  return [...seen];
}

const title = z
  .string()
  .transform(cleanTitle)
  .pipe(z.string().min(1, 'Title is required').max(TITLE_MAX, `Title must be at most ${TITLE_MAX} characters`));

const description = z.string().trim().max(DESCRIPTION_MAX, `Description must be at most ${DESCRIPTION_MAX} characters`);

const status = z.enum(['todo', 'in-progress', 'done']);
const priority = z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]);
const dueDate = z
  .string()
  .refine(isISODate, 'Date must be YYYY-MM-DD')
  .nullable();

const tags = z
  .array(z.string())
  .transform(cleanTags)
  .pipe(z.array(z.string().max(TAG_MAX_LEN, `Tags must be at most ${TAG_MAX_LEN} characters`)).max(TAGS_MAX, `At most ${TAGS_MAX} tags`));

const subtask = z.object({
  id: z.uuid(),
  title,
  done: z.boolean(),
});
const subtasks = z.array(subtask).max(SUBTASKS_MAX, `At most ${SUBTASKS_MAX} subtasks`);

const name = z.string().trim().min(1, 'Name is required').max(BOARD_NAME_MAX, `Name must be at most ${BOARD_NAME_MAX} characters`);

export const boardCreate = z.object({ name });
export const boardUpdate = z
  .object({ name: name.optional(), position: z.number().finite().optional() })
  .refine((v) => v.name !== undefined || v.position !== undefined, 'At least one field is required');

const taskFields = {
  title,
  description,
  status,
  priority,
  dueDate,
  tags,
  subtasks,
  dependsOn: z.array(z.uuid()).max(DEPENDS_ON_MAX),
  position: z.number().finite(),
};

export const taskCreate = z.object({
  id: z.uuid().optional(),
  boardId: z.uuid(),
  title: taskFields.title,
  description: taskFields.description.optional(),
  status: taskFields.status.optional(),
  priority: taskFields.priority.optional(),
  dueDate: taskFields.dueDate.optional(),
  tags: taskFields.tags.optional(),
  subtasks: taskFields.subtasks.optional(),
  dependsOn: taskFields.dependsOn.optional(),
  position: taskFields.position.optional(),
});

export const taskUpdate = z
  .object({
    title: taskFields.title.optional(),
    description: taskFields.description.optional(),
    status: taskFields.status.optional(),
    priority: taskFields.priority.optional(),
    dueDate: taskFields.dueDate.optional(),
    tags: taskFields.tags.optional(),
    subtasks: taskFields.subtasks.optional(),
    dependsOn: taskFields.dependsOn.optional(),
    // null = the client's positionBetween() ran out of room: the server renumbers the column and
    // inserts the task right after `insertAfterId` (null → at the top).
    position: taskFields.position.nullable().optional(),
    insertAfterId: z.uuid().nullable().optional(),
    deletedAt: z.null().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), 'At least one field is required')
  .refine((v) => v.insertAfterId === undefined || v.position === null, {
    message: 'insertAfterId requires position: null',
    path: ['insertAfterId'],
  });

export const batchRequest = z
  .object({
    ids: z.array(z.uuid()).min(1).max(500),
    op: z.enum(['move', 'delete', 'restore']),
    status: status.optional(),
  })
  .refine((v) => v.op !== 'move' || v.status !== undefined, {
    message: 'Move requires a status',
    path: ['status'],
  });

const exportTask = z.object({
  id: z.string(),
  title,
  description: z.string(),
  status,
  priority,
  dueDate,
  tags,
  subtasks,
  dependsOn: z.array(z.string()),
  createdAt: z.iso.datetime({ offset: true }),
  completedAt: z.iso.datetime({ offset: true }).nullable(),
  position: z.number().finite(),
});

export const exportV2 = z.object({
  format: z.literal('task-scheduler'),
  version: z.literal(2),
  exportedAt: z.iso.datetime({ offset: true }),
  board: z.object({ name }),
  tasks: z.array(exportTask),
});

/** GET /api/export: the whole account in one file (each `boards` entry is a v2 board file). */
export const exportAccountFile = z.object({
  format: z.literal('task-scheduler-account'),
  version: z.literal(1),
  exportedAt: z.iso.datetime({ offset: true }),
  account: z.object({ name: z.string(), email: z.string(), image: z.string().optional() }),
  boards: z.array(exportV2),
});

export type TaskCreateInput = z.infer<typeof taskCreate>;
export type TaskUpdateInput = z.infer<typeof taskUpdate>;
export type BatchRequest = z.infer<typeof batchRequest>;
export type ExportV2 = z.infer<typeof exportV2>;
export type ExportAccountFile = z.infer<typeof exportAccountFile>;
