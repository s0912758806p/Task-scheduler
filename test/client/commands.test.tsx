// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/client/api';
import { useTaskCommands } from '@/client/commands';
import { makeStore } from '@/client/store';
import { I18nProvider } from '@/client/i18n';
import type { Locale } from '@/lib/i18n/locale';
import { en, zhTW } from '@/lib/i18n/messages';
import { createToaster, createUndoStack, UndoProvider, useUndo } from '@/client/undo';
import { sampleTasks } from '@/lib/sampleTasks';
import type { Task } from '@/lib/types';
import { installFetch, jsonResponse, route } from '../helpers/fetch';

const SAMPLE_TASKS = sampleTasks('zh-TW');

const BOARD = 'board-1';

function task(id: string, over: Partial<Task> = {}): Task {
  return {
    id,
    boardId: BOARD,
    title: `任務 ${id}`,
    description: null,
    status: 'todo',
    priority: 2,
    dueDate: null,
    position: 1024,
    tags: [],
    subtasks: [],
    dependsOn: [],
    completedAt: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    ...over,
  };
}

let tasks: Task[];
let batchReply: unknown;
let sent: { route: string; body: unknown }[];

beforeEach(() => {
  tasks = [task('a', { position: 1024 }), task('b', { position: 2048 }), task('c', { status: 'in-progress' })];
  batchReply = { updated: [], skipped: [] };
  sent = [];
  installFetch(async (req) => {
    const r = route(req);
    const body = req.method === 'GET' || req.method === 'DELETE' ? undefined : await req.json();
    if (r !== 'GET /api/tasks') sent.push({ route: r, body });
    if (r === 'GET /api/tasks') return jsonResponse(tasks);
    if (r === 'POST /api/tasks/batch') return jsonResponse(batchReply);
    if (r === 'POST /api/tasks') {
      const input = body as Partial<Task> & { id: string };
      return jsonResponse(task(input.id, input), 201);
    }
    if (req.method === 'DELETE') return jsonResponse(null, 204);
    if (req.method === 'PATCH') {
      const id = r.split('/').pop()!;
      const { insertAfterId: _i, position, deletedAt: _d, ...rest } = body as Record<string, unknown>;
      void _i;
      void _d;
      const base = tasks.find((t) => t.id === id)!;
      return jsonResponse({ ...base, ...rest, position: typeof position === 'number' ? position : 5000 });
    }
    return jsonResponse({ error: { code: 'NOT_FOUND', message: 'x' } }, 404);
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function setup(locale?: Locale) {
  const toaster = createToaster();
  const stack = createUndoStack();
  const store = makeStore({ toast: toaster.show, t: () => (locale === 'en' ? en : zhTW) });
  await store.dispatch(api.endpoints.getTasks.initiate());
  const wrapper = ({ children }: { children: ReactNode }) => {
    const tree = (
      <Provider store={store}>
        <UndoProvider stack={stack} toaster={toaster}>
          {children}
        </UndoProvider>
      </Provider>
    );
    return locale ? <I18nProvider locale={locale}>{tree}</I18nProvider> : tree;
  };
  const hook = renderHook(() => ({ cmds: useTaskCommands(), undo: useUndo() }), { wrapper });
  return { hook, toaster };
}

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const patches = () => sent.filter((s) => s.route.startsWith('PATCH'));

describe('useTaskCommands', () => {
  it('move: undo puts the task back after its old predecessor with position: null', async () => {
    const { hook } = await setup();

    await act(() => hook.result.current.cmds.move(tasks[1], 'in-progress', 512, null));
    expect(patches()[0]).toEqual({ route: 'PATCH /api/tasks/b', body: { position: 512, status: 'in-progress' } });
    expect(hook.result.current.undo.toast).toEqual({ text: '已移到進行中：「任務 b」', undoable: true });

    await act(() => hook.result.current.undo.undo());
    expect(patches()[1]).toEqual({
      route: 'PATCH /api/tasks/b',
      body: { status: 'todo', position: null, insertAfterId: 'a' },
    });
  });

  it('move: redo uses the placement it landed on, never a stale number', async () => {
    const { hook } = await setup();

    await act(() => hook.result.current.cmds.move(tasks[0], 'todo', null, 'b')); // a below b
    await act(() => hook.result.current.undo.undo());
    await act(() => hook.result.current.undo.redo());

    expect(patches().map((p) => p.body)).toEqual([
      { position: null, insertAfterId: 'b' },
      { position: null, insertAfterId: null },
      { position: null, insertAfterId: 'b' },
    ]);
  });

  it('refuses to move a blocked todo out of todo, without a request', async () => {
    tasks[1] = task('b', { position: 2048, dependsOn: ['a'] });
    const { hook, toaster } = await setup();

    const result = await act(() => hook.result.current.cmds.move(tasks[1], 'in-progress', 0, null));

    expect(result).toBeNull();
    expect(patches()).toHaveLength(0);
    expect(toaster.get()?.text).toBe('「任務 b」還在等待 1 個前置任務完成');
  });

  it('update to done says 「已完成「…」」; editing a field is undone with the old value', async () => {
    const { hook, toaster } = await setup();

    await act(() => hook.result.current.cmds.update(tasks[2], { status: 'done' }));
    expect(toaster.get()?.text).toBe('已完成「任務 c」');

    await act(() => hook.result.current.cmds.update(tasks[0], { priority: 0 }));
    await act(() => hook.result.current.undo.undo());
    expect(patches().at(-1)).toEqual({ route: 'PATCH /api/tasks/a', body: { priority: 2 } });
  });

  it('remove: toast 「已刪除「…」」, undo restores with deletedAt: null', async () => {
    const { hook } = await setup();

    await act(() => hook.result.current.cmds.remove(tasks[0]));
    expect(sent[0].route).toBe('DELETE /api/tasks/a');
    expect(hook.result.current.undo.toast).toEqual({ text: '已刪除「任務 a」', undoable: true });

    await act(() => hook.result.current.undo.undo());
    expect(patches()[0]).toEqual({ route: 'PATCH /api/tasks/a', body: { deletedAt: null } });
  });

  it('undo answering 404 ends with 「無法復原：任務已不存在」 and drops the command', async () => {
    const { hook, toaster } = await setup();
    await act(() => hook.result.current.cmds.remove(tasks[0]));

    installFetch((req) =>
      route(req) === 'GET /api/tasks'
        ? jsonResponse(tasks)
        : jsonResponse({ error: { code: 'NOT_FOUND', message: '找不到這個任務' } }, 404),
    );
    await act(() => hook.result.current.undo.undo());

    expect(toaster.get()?.text).toBe('無法復原：任務已不存在');
    expect(hook.result.current.undo.canUndo).toBe(false);
    expect(hook.result.current.undo.canRedo).toBe(false);
  });

  it('a silent create after a delete withdraws the toast’s 復原; it never undoes the create', async () => {
    const { hook } = await setup();
    await act(() => hook.result.current.cmds.remove(tasks[0])); // toast 已刪除「任務 a」· 復原
    expect(hook.result.current.undo.toast?.undoable).toBe(true);

    await act(() => hook.result.current.cmds.create({ boardId: BOARD, title: '新任務' })); // no toast
    expect(hook.result.current.undo.toast).toEqual({ text: '已刪除「任務 a」', undoable: false });

    sent = [];
    await act(() => hook.result.current.undo.undoToast());
    expect(sent).toEqual([]); // neither the create nor the delete was undone

    await act(() => hook.result.current.undo.undo()); // ⌘Z still undoes the top: the create
    expect(sent.map((x) => x.route)).toEqual([expect.stringMatching(/^DELETE \/api\/tasks\//)]);
  });

  it('batchMove: reports skipped blocked tasks and undoes only the updated ones', async () => {
    batchReply = { updated: ['a'], skipped: [{ id: 'b', reason: 'TASK_BLOCKED' }] };
    const { hook, toaster } = await setup();

    await act(() => hook.result.current.cmds.batchMove(['a', 'b'], 'done'));
    expect(sent[0]).toEqual({ route: 'POST /api/tasks/batch', body: { ids: ['a', 'b'], op: 'move', status: 'done' } });
    expect(toaster.get()?.text).toBe('已移動 1 筆，1 筆因等待前置任務而略過');

    await act(() => hook.result.current.undo.undo());
    expect(patches()).toEqual([
      { route: 'PATCH /api/tasks/a', body: { status: 'todo', position: null, insertAfterId: null } },
    ]);
  });

  it('batchMove counts only the tasks that changed status', async () => {
    // c is already in-progress: the server lists it as updated, but it did not move
    batchReply = { updated: ['a', 'c'], skipped: [] };
    const { hook } = await setup();

    await act(() => hook.result.current.cmds.batchMove(['a', 'c'], 'in-progress'));

    expect(hook.result.current.undo.toast).toEqual({ text: '已移動 1 筆', undoable: true });
  });

  it('batchMove with nothing to move says 「沒有需要移動的任務」 and pushes no undo', async () => {
    batchReply = { updated: ['c'], skipped: [] };
    const { hook } = await setup();

    await act(() => hook.result.current.cmds.batchMove(['c'], 'in-progress'));

    expect(hook.result.current.undo.toast).toEqual({ text: '沒有需要移動的任務', undoable: false });
    expect(hook.result.current.undo.canUndo).toBe(false);
  });

  it('loadSamples: appends after each column’s current max, creates prerequisites first, one undo', async () => {
    const { hook } = await setup(); // tasks: a (todo 1024), b (todo 2048), c (in-progress 1024)
    let count = 0;
    await act(async () => {
      count = await hook.result.current.cmds.loadSamples(BOARD);
    });
    const posts = sent.filter((s) => s.route === 'POST /api/tasks').map((s) => s.body as Task);
    expect(count).toBe(SAMPLE_TASKS.length);
    expect(posts).toHaveLength(SAMPLE_TASKS.length);

    const byStatus = (status: string) => posts.filter((p) => p.status === status).map((p) => p.position);
    for (const [status, max] of [['todo', 2048], ['in-progress', 1024], ['done', -1024]] as const) {
      const got = byStatus(status);
      expect(Math.min(...got)).toBe(max + 1024);
      expect(got).toEqual([...got].sort((x, y) => x - y)); // list order = column order
    }

    // dependsOn points at ids created earlier in the same run
    const ids = new Set<string>();
    for (const p of posts) {
      for (const dep of p.dependsOn) expect(ids.has(dep)).toBe(true);
      ids.add(p.id);
    }
    expect(posts.some((p) => p.dependsOn.length > 0)).toBe(true);

    sent.length = 0;
    batchReply = { updated: [...ids], skipped: [] };
    await act(() => hook.result.current.undo.undo());
    expect(sent).toEqual([{ route: 'POST /api/tasks/batch', body: { ids: [...ids], op: 'delete' } }]);
  });

  it('batchRemove of 600 ids sends two requests (500 + 100) and merges the answers', async () => {
    const { hook } = await setup();
    const ids = Array.from({ length: 600 }, (_, i) => `x${i}`);
    batchReply = { updated: [], skipped: [] };
    let result: { updated: string[] } | null = null;
    await act(async () => {
      result = await hook.result.current.cmds.batchRemove(ids);
    });
    const posts = sent.filter((s) => s.route === 'POST /api/tasks/batch').map((s) => (s.body as { ids: string[] }).ids.length);
    expect(posts).toEqual([500, 100]);
    expect(result).not.toBeNull();
  });

  describe('in English', () => {
    it('move to another column: toast, then undo toast and label are English', async () => {
      const { hook, toaster } = await setup('en');
      await act(() => hook.result.current.cmds.move(tasks[1], 'in-progress', 512, null));
      expect(toaster.get()?.text).toBe('Moved to In progress: “任務 b”');
      await act(() => hook.result.current.undo.undo());
      expect(toaster.get()?.text).toBe('Undone: Move “任務 b”');
    });

    it('done, edit label, delete and the blocked refusal', async () => {
      tasks[1] = task('b', { position: 2048, dependsOn: ['a'] });
      const { hook, toaster } = await setup('en');
      await act(() => hook.result.current.cmds.move(tasks[1], 'in-progress', 0, null));
      expect(toaster.get()?.text).toBe('“任務 b” is waiting for 1 prerequisite task to finish');

      await act(() => hook.result.current.cmds.update(tasks[2], { status: 'done' }));
      expect(toaster.get()?.text).toBe('Completed “任務 c”');

      await act(() => hook.result.current.cmds.update(tasks[0], { priority: 0 }));
      await act(() => hook.result.current.undo.undo());
      expect(toaster.get()?.text).toBe('Undone: Edit “任務 a”');

      await act(() => hook.result.current.cmds.remove(tasks[0]));
      expect(toaster.get()?.text).toBe('Deleted “任務 a”');
      await act(() => hook.result.current.undo.undo());
      expect(toaster.get()?.text).toBe('Undone: Delete “任務 a”');
    });

    it('loadSamples creates the English samples, toasts in English and undoes with an English label', async () => {
      const { hook, toaster } = await setup('en');
      await act(async () => {
        await hook.result.current.cmds.loadSamples(BOARD);
      });
      const posts = sent.filter((s) => s.route === 'POST /api/tasks').map((s) => s.body as Task);
      expect(posts).toHaveLength(SAMPLE_TASKS.length);
      expect(posts.every((p) => !/[一-鿿]/.test(p.title))).toBe(true);
      expect(toaster.get()?.text).toBe(`Loaded ${SAMPLE_TASKS.length} sample tasks`);
      batchReply = { updated: posts.map((p) => p.id), skipped: [] };
      await act(() => hook.result.current.undo.undo());
      expect(toaster.get()?.text).toBe('Undone: Load sample tasks');
    });

    it('create label', async () => {
      const { hook, toaster } = await setup('en');
      await act(() => hook.result.current.cmds.create({ boardId: 'x', title: 'New one' }));
      await act(() => hook.result.current.undo.undo());
      expect(toaster.get()?.text).toBe('Undone: Create “New one”');
    });

    it('batch move: skipped, singular/plural, nothing to move', async () => {
      batchReply = { updated: ['a'], skipped: [{ id: 'b', reason: 'TASK_BLOCKED' }] };
      const { hook, toaster } = await setup('en');
      await act(() => hook.result.current.cmds.batchMove(['a', 'b'], 'done'));
      expect(toaster.get()?.text).toBe('Moved 1 task, skipped 1 waiting on prerequisites');
      await act(() => hook.result.current.undo.undo());
      expect(toaster.get()?.text).toBe('Undone: Move 1 task');

      batchReply = { updated: ['a', 'b'], skipped: [] };
      await act(() => hook.result.current.cmds.batchMove(['a', 'b'], 'done'));
      expect(toaster.get()?.text).toBe('Moved 2 tasks');

      batchReply = { updated: ['c'], skipped: [] };
      await act(() => hook.result.current.cmds.batchMove(['c'], 'in-progress'));
      expect(toaster.get()?.text).toBe('No tasks needed to move');
    });

    it('batch delete: plural toast and undo label', async () => {
      batchReply = { updated: ['a', 'b', 'c'], skipped: [] };
      const { hook, toaster } = await setup('en');
      await act(() => hook.result.current.cmds.batchRemove(['a', 'b', 'c']));
      expect(toaster.get()?.text).toBe('Deleted 3 tasks');
      await act(() => hook.result.current.undo.undo());
      expect(toaster.get()?.text).toBe('Undone: Delete 3 tasks');
    });
  });
});
