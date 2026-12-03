import { describe, expect, it } from 'vitest';
import { en, zhTW } from '@/lib/i18n/messages';
import { MAX_LEGACY_BOARDS } from '@/lib/legacy';
import { MAX_IMPORT_TASKS } from '@/server/services/importExport';
import { MAX_BOARDS_PER_USER, MAX_TASK_ROWS_PER_USER } from '@/server/services/quota';

// The dictionaries hard-code the caps (src/lib must not import server modules); this binds them to the real constants.
const fmt = (n: number) => n.toLocaleString('en-US');

describe.each([
  ['zh-TW', zhTW],
  ['en', en],
])('%s limit messages carry the real caps', (_name, t) => {
  it.each([
    ['BOARD_LIMIT_REACHED', MAX_BOARDS_PER_USER],
    ['TASK_LIMIT_REACHED', MAX_TASK_ROWS_PER_USER],
    ['TOO_MANY_TASKS', MAX_IMPORT_TASKS],
    ['TOO_MANY_BOARDS', MAX_LEGACY_BOARDS],
  ] as const)('%s mentions %d', (code, n) => {
    expect(t.errors.codes[code]).toContain(fmt(n));
  });
});

it('keeps the baseline zh wording the README quotes', () => {
  expect(zhTW.errors.codes.BOARD_LIMIT_REACHED).toBe('每個帳號最多 100 個看板');
  expect(zhTW.errors.codes.TASK_LIMIT_REACHED).toContain('任務數量已達上限');
});
