'use client';
// useTaskCommands(): every user-level task write goes through here. Each command calls the
// (optimistic) mutation, and on success pushes the reverse Command onto the undo stack (spec §6.4)
// and shows the toast. Failures were already toasted by the API layer; commands then resolve to
// null / false / 0 instead of throwing.
// - create(input): client-generated id. undo = soft delete; redo = restore.
// - update(task, patch, label?): undo = PATCH the old values back; redo = PATCH again. A change of
//   status or position (a move) is undone with `position: null` + `insertAfterId` = the task that
//   preceded it before the move (null → top), so the server renumbers and the order comes back
//   even if numeric positions went stale. Leaving todo while blocked is refused up front with a
//   toast. Toasts: → done `commands.completedToast` (zh 「已完成「…」」); other status changes
//   `commands.movedToToast(column, title)` (zh 「已移到<欄>：「…」」, column = `status` dictionary entry).
//   Title and description callers debounce 600 ms themselves.
// - move(task, status, position, insertAfterId): update() with the drop target (`position` null →
//   the server renumbers and inserts after `insertAfterId`).
// - remove(task): soft delete; undo = PATCH deletedAt: null; toast `commands.deletedToast` (zh 「已刪除「…」」).
// - batchMove(ids, status) / batchRemove(ids): one batch request; undo covers only the `updated`
//   ids (a batch move is undone task by task in old column order with insertAfterId; a batch delete
//   with a batch restore). Toast `movedManyToast(N)` (or `movedManySkippedToast(N, M)`; zh 「已移動 N 筆」 / 「，M 筆因等待前置任務而略過」) /
//   `deletedManyToast(N)` (zh 「已刪除 N 筆」), where N
//   counts only tasks whose status actually changed (the server also lists tasks that were already
//   in the target status as updated); nothing moved and nothing skipped → `nothingToMove`.
//   All command texts (undo labels and toasts, loadSamples' included) come from the dictionary
//   section `commands` in the current locale (useT); column names from `status`.
// - loadSamples(boardId): creates sampleTasks(locale) — the sample set in the current UI language (dates relative to today, dependsOn mapped by title to
//   the newly created ids; a prerequisite is always created before its dependents). They go AFTER the
//   board's existing tasks: each column continues from its current max position. One undo command:
//   undo = batch delete them; redo = batch restore.
import { useMemo } from 'react';
import { addDays, todayISO } from '@/lib/dates';
import { POSITION_STEP } from '@/lib/position';
import { sampleTasks, type SampleTask } from '@/lib/sampleTasks';
import { columnTasks, indexById, openBlockers } from '@/lib/taskQueries';
import type { Task, TaskStatus } from '@/lib/types';
import {
  api,
  useBatchTasksMutation,
  useCreateTaskMutation,
  useDeleteTaskMutation,
  useUpdateTaskMutation,
  type BatchResult,
  type CreateTaskArg,
  type TaskPatch,
} from './api';
import { useLocale, useT } from './i18n';
import { useAppStore } from './store';
import { useUndo } from './undo';

export type NewTaskInput = Omit<CreateTaskArg, 'id'> & { id?: string };

const FIELD_KEYS = ['title', 'description', 'priority', 'dueDate', 'tags', 'subtasks', 'dependsOn'] as const;

/** Id of the task right above `task` in its column (null → it is at the top). */
function prevInColumn(task: Task, list: Task[]): string | null {
  const col = columnTasks(
    list.filter((t) => t.boardId === task.boardId),
    task.status,
  );
  const i = col.findIndex((t) => t.id === task.id);
  return i > 0 ? col[i - 1].id : null;
}

export function useTaskCommands() {
  const store = useAppStore();
  const t = useT();
  const msg = t.commands;
  const locale = useLocale();
  const [createTask] = useCreateTaskMutation();
  const [updateTask] = useUpdateTaskMutation();
  const [deleteTask] = useDeleteTaskMutation();
  const [batchTasks] = useBatchTasksMutation();
  const { push, showToast } = useUndo();

  return useMemo(() => {
    const cached = () => api.endpoints.getTasks.select()(store.getState()).data ?? [];

    const restore = async (task: Task) => {
      await updateTask({ id: task.id, patch: { deletedAt: null }, snapshot: task }).unwrap();
    };
    const softDelete = async (id: string) => {
      await deleteTask(id).unwrap();
    };
    const batch = async (ids: string[], op: 'delete' | 'restore') => {
      await batchTasks({ ids, op }).unwrap();
    };

    async function create(input: NewTaskInput): Promise<Task | null> {
      const id = input.id ?? crypto.randomUUID();
      try {
        const task = await createTask({ ...input, id }).unwrap();
        push({ label: msg.created(task.title), undo: () => softDelete(id), redo: () => restore(task) });
        return task;
      } catch {
        return null;
      }
    }

    async function update(task: Task, patch: TaskPatch, label?: string): Promise<Task | null> {
      const list = cached();
      const statusChange = patch.status !== undefined && patch.status !== task.status;
      const moving = statusChange || patch.position !== undefined;

      if (statusChange && task.status === 'todo') {
        const blockers = openBlockers({ ...task, dependsOn: patch.dependsOn ?? task.dependsOn }, indexById(list));
        if (blockers.length > 0) {
          showToast(msg.waiting(task.title, blockers.length));
          return null;
        }
      }

      const inverse: TaskPatch = {};
      const forward: TaskPatch = {};
      for (const key of FIELD_KEYS) {
        if (patch[key] === undefined) continue;
        Object.assign(inverse, { [key]: key === 'description' ? (task.description ?? '') : task[key] });
        Object.assign(forward, { [key]: patch[key] });
      }
      if (moving) {
        Object.assign(inverse, {
          ...(statusChange && { status: task.status }),
          position: null,
          insertAfterId: prevInColumn(task, list),
        });
      }

      let saved: Task;
      try {
        saved = await updateTask({ id: task.id, patch }).unwrap();
      } catch {
        return null;
      }

      if (moving) {
        // Where the task landed: the caller's insertAfterId, the top (status change without
        // position), or its neighbour in the cache (numeric position — no renumber happened).
        const landedAfter =
          patch.position === null
            ? (patch.insertAfterId ?? null)
            : patch.position === undefined
              ? null
              : prevInColumn(saved, cached());
        Object.assign(forward, {
          ...(statusChange && { status: patch.status }),
          position: null,
          insertAfterId: landedAfter,
        });
      }

      push({
        label: label ?? (moving ? msg.moved(task.title) : msg.edited(task.title)),
        undo: async () => {
          await updateTask({ id: task.id, patch: inverse }).unwrap();
        },
        redo: async () => {
          await updateTask({ id: task.id, patch: forward }).unwrap();
        },
      });
      if (statusChange) {
        showToast(
          patch.status === 'done'
            ? msg.completedToast(saved.title)
            : msg.movedToToast(t.status[patch.status!], saved.title),
          true,
        );
      }
      return saved;
    }

    function move(
      task: Task,
      status: TaskStatus,
      position: number | null,
      insertAfterId: string | null,
    ): Promise<Task | null> {
      const patch: TaskPatch =
        position === null ? { position: null, insertAfterId } : { position };
      if (status !== task.status) patch.status = status;
      return update(task, patch);
    }

    async function remove(task: Task): Promise<boolean> {
      try {
        await deleteTask(task.id).unwrap();
      } catch {
        return false;
      }
      push({ label: msg.deleted(task.title), undo: () => restore(task), redo: () => softDelete(task.id) });
      showToast(msg.deletedToast(task.title), true);
      return true;
    }

    async function batchMove(ids: string[], status: TaskStatus): Promise<BatchResult | null> {
      const list = cached();
      const byId = indexById(list);
      const before = new Map(ids.flatMap((id) => (byId.has(id) ? [[id, byId.get(id)!] as const] : [])));
      const prev = new Map([...before.values()].map((t) => [t.id, prevInColumn(t, list)]));
      let result: BatchResult;
      try {
        result = await batchTasks({ ids, op: 'move', status }).unwrap();
      } catch {
        return null;
      }

      // Old column order, so a task's predecessor (if it moved too) is put back before it.
      const moved = result.updated
        .map((id) => before.get(id))
        .filter((t): t is Task => t !== undefined && t.status !== status)
        .sort((a, b) => a.status.localeCompare(b.status) || a.position - b.position);
      if (moved.length > 0) {
        push({
          label: msg.movedMany(moved.length),
          undo: async () => {
            for (const t of moved) {
              await updateTask({
                id: t.id,
                patch: { status: t.status, position: null, insertAfterId: prev.get(t.id) ?? null },
              }).unwrap();
            }
          },
          redo: async () => {
            await batchTasks({ ids: moved.map((t) => t.id), op: 'move', status }).unwrap();
          },
        });
      }
      const blocked = result.skipped.filter((s) => s.reason === 'TASK_BLOCKED').length;
      showToast(
        blocked > 0
          ? msg.movedManySkippedToast(moved.length, blocked)
          : moved.length > 0
            ? msg.movedManyToast(moved.length)
            : msg.nothingToMove,
        moved.length > 0,
      );
      return result;
    }

    async function batchRemove(ids: string[]): Promise<BatchResult | null> {
      let result: BatchResult;
      try {
        result = await batchTasks({ ids, op: 'delete' }).unwrap();
      } catch {
        return null;
      }
      const removed = result.updated;
      if (removed.length > 0) {
        push({
          label: msg.deletedMany(removed.length),
          undo: () => batch(removed, 'restore'),
          redo: () => batch(removed, 'delete'),
        });
      }
      showToast(msg.deletedManyToast(removed.length), removed.length > 0);
      return result;
    }

    async function loadSamples(boardId: string): Promise<number> {
      const today = todayISO();
      const idByTitle = new Map<string, string>();
      const next: Partial<Record<TaskStatus, number>> = {};
      for (const t of cached()) {
        if (t.boardId !== boardId) continue;
        next[t.status] = Math.max(next[t.status] ?? 0, t.position + POSITION_STEP);
      }
      // Prerequisites first (the API rejects an unknown dependsOn id); a sample that waits on a
      // later one is simply created after it. Column positions still follow the list order.
      const samples = sampleTasks(locale);
      const order: SampleTask[] = [];
      const visit = (s: SampleTask, seen: Set<string>) => {
        if (order.includes(s) || seen.has(s.title)) return;
        seen.add(s.title);
        for (const dep of s.dependsOnTitles ?? []) {
          const d = samples.find((x) => x.title === dep);
          if (d) visit(d, seen);
        }
        order.push(s);
      };
      for (const s of samples) visit(s, new Set());
      const position = new Map<SampleTask, number>();
      for (const s of samples) {
        position.set(s, next[s.status] ?? 0);
        next[s.status] = (next[s.status] ?? 0) + POSITION_STEP;
      }
      const created: string[] = [];
      for (const s of order) {
        const id = crypto.randomUUID();
        idByTitle.set(s.title, id);
        try {
          await createTask({
            id,
            boardId,
            title: s.title,
            description: s.description,
            status: s.status,
            priority: s.priority,
            dueDate: s.dueInDays === null ? null : addDays(today, s.dueInDays),
            tags: s.tags,
            subtasks: s.subtasks.map((st) => ({ id: crypto.randomUUID(), ...st })),
            dependsOn: (s.dependsOnTitles ?? []).flatMap((t) => idByTitle.get(t) ?? []),
            position: position.get(s)!,
          }).unwrap();
        } catch {
          break;
        }
        created.push(id);
      }
      if (created.length > 0) {
        push({
          label: msg.loadSamplesLabel,
          undo: () => batch(created, 'delete'),
          redo: () => batch(created, 'restore'),
        });
        showToast(msg.samplesLoadedToast(created.length), true);
      }
      return created.length;
    }

    return { create, update, move, remove, batchMove, batchRemove, loadSamples };
  }, [store, msg, t, locale, createTask, updateTask, deleteTask, batchTasks, push, showToast]);
}
