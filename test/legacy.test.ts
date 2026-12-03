import { describe, expect, it } from 'vitest';
import { normalizeImportFile, normalizeLocalStorage } from '@/lib/legacy';
import { ApiError } from '@/server/errors';

const TZ = 'Asia/Taipei';
const ZH_NAME = '我的看板';
const base = { status: 'todo', priority: 2, createdAt: 1700000000000 };

describe('normalizeImportFile (legacy array)', () => {
  it('converts ms dueDate by time zone and keeps dependsOn source ids', () => {
    // 2026-03-10 23:30 in Taipei == 2026-03-10T15:30Z
    const due = Date.UTC(2026, 2, 10, 15, 30);
    const r = normalizeImportFile(
      [
        { ...base, id: '4', boardId: 'default', title: 'A' },
        { ...base, id: '5', boardId: 'default', title: 'B', dueDate: due, dependsOn: ['4'] },
      ],
      TZ,
    );
    expect(r.tasks[1].dueDate).toBe('2026-03-10');
    expect(r.tasks[1].dependsOnSourceIds).toEqual(['4']);
    expect(r.tasks[0].position).toBeLessThan(r.tasks[1].position);
    expect(r.warnings).toEqual([]);
  });
  it('repairs invalid priority and status with warnings', () => {
    const r = normalizeImportFile(
      [{ id: '1', title: 'x' }, { ...base, id: '2', title: 'y', priority: 9, status: 'weird' }],
      TZ,
    );
    expect(r.tasks[1].priority).toBe(2);
    expect(r.tasks[1].status).toBe('todo');
    expect(r.warnings).toContainEqual({ code: 'INVALID_PRIORITY', row: 2 });
    expect(r.warnings).toContainEqual({ code: 'INVALID_STATUS', row: 2 });
  });
  it('skips blank titles, truncates long ones, keeps completedAt only when done', () => {
    const r = normalizeImportFile(
      [
        { ...base, id: '1', title: '  ' },
        { ...base, id: '2', title: 'a'.repeat(250), description: 'd'.repeat(5001) },
        { ...base, id: '3', title: 'done', status: 'done', completedAt: 1700000100000 },
        { ...base, id: '4', title: 'open', completedAt: 1700000100000 },
      ],
      TZ,
    );
    expect(r.tasks.map((t) => t.sourceId)).toEqual(['2', '3', '4']);
    expect(r.tasks[0].title).toHaveLength(200);
    expect(r.tasks[0].description).toHaveLength(5000);
    expect(r.tasks[1].completedAt).toBe(new Date(1700000100000).toISOString());
    expect(r.tasks[2].completedAt).toBeNull();
    expect(r.warnings).toContainEqual({ code: 'MISSING_TITLE', row: 1 });
    expect(r.warnings.filter((w) => w.row === 2)).toEqual([
      { code: 'TITLE_TRUNCATED', row: 2, limit: 200 },
      { code: 'DESCRIPTION_TRUNCATED', row: 2, limit: 5000 },
    ]);
    // positions follow file order after skipping
    expect(r.tasks.map((t) => t.position)).toEqual([1024, 2048, 3072]);
  });
  it('normalises tags and subtasks, regenerating subtask ids', () => {
    const subs = Array.from({ length: 55 }, (_, i) => ({ id: String(i), title: `s${i}`, done: i === 0 }));
    const r = normalizeImportFile(
      [{ ...base, id: '1', title: 'x', tags: [' a ', 'a', ''], subtasks: [{ id: '1', title: '  ', done: true }, ...subs] }],
      TZ,
    );
    expect(r.tasks[0].tags).toEqual(['a']);
    expect(r.tasks[0].subtasks).toHaveLength(50);
    expect(r.tasks[0].subtasks[0]).toMatchObject({ title: 's0', done: true });
    expect(r.tasks[0].subtasks[0].id).toMatch(/^[0-9a-f-]{36}$/);
    expect(r.warnings).toContainEqual({ code: 'SUBTASKS_TRUNCATED', row: 1, limit: 50 });
  });
});

describe('structured warnings', () => {
  it('reports a non-object row as INVALID_ROW and extra tags as TAGS_TRUNCATED (1-based rows)', () => {
    const tags = Array.from({ length: 21 }, (_, i) => `t${i}`);
    const r = normalizeImportFile(['junk', { ...base, id: '2', title: 'x', tags }], TZ);
    expect(r.warnings).toEqual([
      { code: 'INVALID_ROW', row: 1 },
      { code: 'TAGS_TRUNCATED', row: 2, limit: 20 },
    ]);
    expect(r.tasks[0].tags).toHaveLength(20);
  });
});

describe('robustness', () => {
  it('treats out-of-range ms values as invalid instead of throwing', () => {
    const r = normalizeImportFile([{ ...base, id: '1', title: 'x', dueDate: 1e20, createdAt: 1e20 }], TZ);
    expect(r.tasks[0].dueDate).toBeNull();
    expect(r.warnings).toEqual([{ code: 'INVALID_DUE_DATE', row: 1 }]);
    expect(Number.isNaN(Date.parse(r.tasks[0].createdAt))).toBe(false);
  });
  it('rejects an invalid time zone with INVALID_TIME_ZONE', () => {
    expect(() => normalizeImportFile([], 'Mars/Olympus')).toThrowError(
      expect.objectContaining({ status: 400, code: 'INVALID_TIME_ZONE' }),
    );
    expect(() => normalizeLocalStorage({ boards: null, tasks: [] }, 'Mars/Olympus', ZH_NAME)).toThrowError(
      expect.objectContaining({ code: 'INVALID_TIME_ZONE' }),
    );
  });
});

describe('normalizeImportFile (v2)', () => {
  const fixture = {
    format: 'task-scheduler',
    version: 2,
    exportedAt: '2026-11-23T00:00:00.000Z',
    board: { name: '工作' },
    tasks: ['三', '一', '二'].map((title, i) => ({
      id: `id${i}`, title, description: '', status: 'todo', priority: 1, dueDate: '2026-12-01',
      tags: [], subtasks: [], dependsOn: i ? ['id0'] : [], createdAt: '2026-11-01T00:00:00.000Z',
      completedAt: null, position: 5000 - i,
    })),
  };
  it('round-trips titles and order', () => {
    const r = normalizeImportFile(fixture, TZ);
    expect(r.tasks.map((t) => t.title)).toEqual(['三', '一', '二']);
    expect(r.tasks[0].dueDate).toBe('2026-12-01');
    expect(r.tasks[1].dependsOnSourceIds).toEqual(['id0']);
    expect(r.warnings).toEqual([]);
  });
  it('nulls an invalid dueDate with a warning', () => {
    const r = normalizeImportFile({ ...fixture, tasks: [{ ...fixture.tasks[0], dueDate: 1700000000000 }] }, TZ);
    expect(r.tasks[0].dueDate).toBeNull();
    expect(r.warnings).toEqual([{ code: 'INVALID_DUE_DATE', row: 1 }]);
  });
});

describe('normalizeImportFile (invalid)', () => {
  it.each([{ foo: 1 }, null, 'x', 5, { format: 'task-scheduler', version: 1, tasks: [] }])(
    'throws INVALID_IMPORT_FILE for %j',
    (bad) => {
      try {
        normalizeImportFile(bad, TZ);
        expect.unreachable();
      } catch (e) {
        expect(e).toBeInstanceOf(ApiError);
        expect(e).toMatchObject({ status: 400, code: 'INVALID_IMPORT_FILE' });
      }
    },
  );
});

describe('normalizeLocalStorage', () => {
  const boards = {
    boards: [
      { id: 'default', name: '我的看板', createdAt: 1 },
      { id: 'b2', name: '副業', createdAt: 2 },
    ],
    activeBoardId: 'b2',
  };
  it('groups tasks by board; missing or unknown boardId goes to default', () => {
    const r = normalizeLocalStorage(
      {
        boards,
        tasks: [
          { ...base, id: '1', title: 'a', boardId: 'b2' },
          { ...base, id: '2', title: 'b' },
          { ...base, id: '3', title: 'c', boardId: 'ghost' },
        ],
      },
      TZ,
      ZH_NAME,
    );
    expect(r.boards.map((b) => b.sourceId)).toEqual(['default', 'b2']);
    expect(r.tasksByBoard.b2.tasks.map((t) => t.title)).toEqual(['a']);
    expect(r.tasksByBoard.default.tasks.map((t) => t.title)).toEqual(['b', 'c']);
  });
  it('falls back to a single default board, named by the caller, when boards are missing', () => {
    const r = normalizeLocalStorage({ boards: null, tasks: [{ ...base, id: '1', title: 'a', boardId: 'x' }] }, TZ, ZH_NAME);
    expect(r.boards).toEqual([{ sourceId: 'default', name: '我的看板' }]);
    expect(r.tasksByBoard.default.tasks).toHaveLength(1);
    const en = normalizeLocalStorage({ boards: null, tasks: [] }, TZ, 'My board');
    expect(en.boards).toEqual([{ sourceId: 'default', name: 'My board' }]);
  });
  it('creates the default board when only unknown boards are referenced', () => {
    const r = normalizeLocalStorage(
      { boards: { boards: [{ id: 'b2', name: 'X' }] }, tasks: [{ ...base, id: '1', title: 'a' }] },
      TZ,
      'My board',
    );
    expect(r.boards).toEqual([
      { sourceId: 'b2', name: 'X' },
      { sourceId: 'default', name: 'My board' },
    ]);
    expect(r.tasksByBoard.default.tasks).toHaveLength(1);
  });
  it('tolerates non-array tasks', () => {
    const r = normalizeLocalStorage({ boards: undefined, tasks: 'junk' }, TZ, ZH_NAME);
    expect(r.tasksByBoard.default.tasks).toEqual([]);
  });
});

describe('import size guards', () => {
  it('keeps at most 50 dependsOn per row, with a warning', () => {
    const deps = Array.from({ length: 60 }, (_, i) => `d${i}`);
    const r = normalizeImportFile([{ id: 'a', title: 'A', status: 'todo', priority: 2, dependsOn: deps }], 'Asia/Taipei');
    expect(r.tasks[0].dependsOnSourceIds).toHaveLength(50);
    expect(r.warnings).toContainEqual({ code: 'DEPENDENCIES_TRUNCATED', row: 1, limit: 50 });
  });

  it('rejects more than 100 legacy boards with 413 TOO_MANY_BOARDS', () => {
    const boards = { boards: Array.from({ length: 101 }, (_, i) => ({ id: `b${i}`, name: `B${i}` })) };
    expect(() => normalizeLocalStorage({ boards, tasks: [] }, 'Asia/Taipei', ZH_NAME)).toThrowError(
      expect.objectContaining({ status: 413, code: 'TOO_MANY_BOARDS' }),
    );
  });

  it('still de-duplicates legacy boards by id', () => {
    const boards = { boards: [{ id: 'x', name: 'X' }, { id: 'x', name: 'X2' }, { id: 'y', name: 'Y' }] };
    const r = normalizeLocalStorage({ boards, tasks: [] }, 'Asia/Taipei', ZH_NAME);
    expect(r.boards.map((b) => b.sourceId)).toEqual(['x', 'y']);
  });
});
