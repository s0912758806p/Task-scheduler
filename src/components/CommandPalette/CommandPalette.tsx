'use client';
// ⌘K command palette (spec §9): texts come from the dictionary (`palette`), names below are the
// zh-TW wording. AntD Modal (no footer, 620 wide, top 120) opened by
// uiSlice.paletteOpen. Two groups share one highlighted index: tasks (「任務」, every board's tasks, title or
// tag contains the query, case-insensitive; empty query → the 3 most recently updated, otherwise up to
// 6; meta `<board name> · <status>`) and actions (「動作」: new task, go to Today, toggle theme,
// import / export, enable due reminders, undo, switch language (id `switch-language`: setLocale to
// the other locale; its language name is rendered in a <span lang=…>), switch to each board; the query filters them by label).
// ↑/↓ move the highlight, hover moves it, Enter runs it, Esc is the Modal's own; keys of an IME
// composition (isImeEnter, Safari's keyCode-229 Enter included) are ignored. Enter on a task opens
// `/b/<boardId>?task=<id>`. No match at all → `palette.empty(q)` (「找不到「q」— 按 ↵ 直接建立成新任務」) and Enter creates
// the task from parseQuickAdd(q, today) on the current board (/focus: the first board) and opens it.
// Import / export and enable-reminders call `onExportImport` (opens the DataMenu dialog, which offers
// export-all-data everywhere and the board actions on a board) / `onReminders` (enables due-date reminders); both work everywhere.
import { Modal } from 'antd';
import { usePathname, useRouter } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';
import { useGetBoardsQuery, useGetTasksQuery } from '@/client/api';
import { useLocale, useSetLocale, useT } from '@/client/i18n';
import { useTaskCommands } from '@/client/commands';
import { useAppDispatch, useAppSelector } from '@/client/store';
import { useThemePreference } from '@/client/theme';
import { setPaletteOpen } from '@/client/uiSlice';
import { useUndo } from '@/client/undo';
import { useToday } from '@/client/useToday';
import { isImeEnter } from '@/lib/ime';
import { htmlLang, type Locale } from '@/lib/i18n/locale';
import { LANGUAGE_NAMES } from '@/lib/i18n/messages';
import { parseQuickAdd } from '@/lib/quickAddParser';
import { nextTheme } from '@/lib/theme';
import styles from './CommandPalette.module.scss';

export interface CommandPaletteProps {
  onExportImport: () => void;
  onReminders: () => void;
}

/** The other language's name inside `label` wrapped in <span lang=…> (WCAG 3.1.2); text unchanged. */
function withLangSpan(label: string, other: Locale): ReactNode {
  const name = LANGUAGE_NAMES[other];
  const at = label.indexOf(name);
  if (at < 0) return label;
  return (
    <>
      {label.slice(0, at)}
      <span lang={htmlLang(other)}>{name}</span>
      {label.slice(at + name.length)}
    </>
  );
}

interface Item {
  id: string;
  group: 'task' | 'action';
  label: string;
  meta?: string;
  disabled?: boolean;
  run: () => void;
}

const RECENT = 3;
const MAX_RESULTS = 6;

export function CommandPalette(props: CommandPaletteProps) {
  const open = useAppSelector((s) => s.ui.paletteOpen);
  const dispatch = useAppDispatch();
  const t = useT();
  return (
    <Modal
      open={open}
      footer={null}
      closable={false}
      width={620}
      style={{ top: 120 }}
      destroyOnHidden
      title={null}
      aria-label={t.palette.ariaLabel}
      onCancel={() => dispatch(setPaletteOpen(false))}
    >
      <PaletteBody {...props} />
    </Modal>
  );
}

function PaletteBody({ onExportImport, onReminders }: CommandPaletteProps) {
  const t = useT();
  const locale = useLocale();
  const otherLocale: Locale = locale === 'en' ? 'zh-TW' : 'en';
  const setLocale = useSetLocale();
  const router = useRouter();
  const pathname = usePathname();
  const dispatch = useAppDispatch();
  const { data: boards = [] } = useGetBoardsQuery();
  const { data: tasks = [] } = useGetTasksQuery();
  const { pref, setPref } = useThemePreference();
  const { undo, canUndo } = useUndo();
  const cmds = useTaskCommands();
  const today = useToday();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const q = query.trim();
  const currentBoardId = /^\/b\/([^/]+)/.exec(pathname)?.[1] ?? null;
  const createBoardId = currentBoardId ?? boards[0]?.id ?? null;

  const items = useMemo(() => {
    const close = () => dispatch(setPaletteOpen(false));
    const go = (href: string) => {
      close();
      router.push(href);
    };
    const boardName = new Map(boards.map((b) => [b.id, b.name]));
    const needle = q.toLowerCase();

    const sorted = [...tasks].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const matched = needle
      ? sorted
          .filter((task) => task.title.toLowerCase().includes(needle) || task.tags.some((g) => g.toLowerCase().includes(needle)))
          .slice(0, MAX_RESULTS)
      : sorted.slice(0, RECENT);
    const taskItems: Item[] = matched.map((task) => ({
      id: `task-${task.id}`,
      group: 'task',
      label: task.title,
      meta: `${boardName.get(task.boardId) ?? ''} · ${t.status[task.status]}`,
      run: () => go(`/b/${task.boardId}?task=${task.id}`),
    }));

    const actions: Item[] = [
      { id: 'a-new', group: 'action', label: t.palette.newTask, run: () => { close(); router.push('?task=new', { scroll: false }); } },
      { id: 'a-focus', group: 'action', label: t.palette.goFocus, run: () => go('/focus') },
      { id: 'a-theme', group: 'action', label: t.palette.toggleTheme, run: () => { close(); setPref(nextTheme(pref)); } },
      { id: 'a-xfer', group: 'action', label: t.palette.importExport, run: () => { close(); onExportImport(); } },
      { id: 'a-remind', group: 'action', label: t.palette.enableReminders, run: () => { close(); onReminders(); } },
      { id: 'a-undo', group: 'action', label: t.palette.undo, disabled: !canUndo, run: () => { close(); void undo(); } },
      {
        id: 'switch-language',
        group: 'action',
        label: t.palette.switchLanguage,
        run: () => { close(); setLocale(locale === 'en' ? 'zh-TW' : 'en'); },
      },
      ...boards.map<Item>((b) => ({
        id: `a-board-${b.id}`,
        group: 'action',
        label: t.palette.switchToBoard(b.name),
        run: () => go(`/b/${b.id}`),
      })),
    ];
    const actionItems = needle ? actions.filter((a) => a.label.toLowerCase().includes(needle)) : actions;
    return [...taskItems, ...actionItems];
  }, [tasks, boards, q, pref, canUndo, undo, setPref, router, dispatch, onExportImport, onReminders, t, locale, setLocale]);

  const highlighted = Math.min(active, Math.max(items.length - 1, 0));

  async function createFromQuery() {
    if (!q || !createBoardId) return;
    const parsed = parseQuickAdd(q, today);
    if (!parsed.title) return;
    const task = await cmds.create({
      boardId: createBoardId,
      title: parsed.title,
      ...(parsed.priority !== null && { priority: parsed.priority }),
      tags: parsed.tags,
      dueDate: parsed.dueDate,
    });
    if (!task) return;
    dispatch(setPaletteOpen(false));
    router.push(`/b/${task.boardId}?task=${task.id}`);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (isImeEnter(e)) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (items.length === 0) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((highlighted + step + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items.length === 0) void createFromQuery();
      else if (!items[highlighted].disabled) items[highlighted].run();
    }
  }

  const groups = [
    { title: t.palette.tasks, items: items.filter((i) => i.group === 'task') },
    { title: t.palette.actions, items: items.filter((i) => i.group === 'action') },
  ];

  return (
    <div className={styles.palette}>
      <input
        autoFocus
        className={styles.input}
        placeholder={t.palette.placeholder}
        aria-label={t.palette.placeholder}
        role="combobox"
        aria-expanded="true"
        aria-controls="palette-list"
        aria-activedescendant={items.length > 0 ? `palette-${items[highlighted].id}` : undefined}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
      />
      <div className={styles.list} id="palette-list" role="listbox" aria-label={t.palette.results}>
        {items.length === 0 && q && <p className={styles.empty}>{t.palette.empty(q)}</p>}
        {groups.map(
          (g) =>
            g.items.length > 0 && (
              <div key={g.title} role="group" aria-label={g.title}>
                <div className={styles.groupTitle} aria-hidden="true">
                  {g.title}
                </div>
                {g.items.map((item) => {
                  const index = items.indexOf(item);
                  return (
                    <div
                      key={item.id}
                      id={`palette-${item.id}`}
                      role="option"
                      aria-selected={index === highlighted}
                      aria-disabled={item.disabled || undefined}
                      className={`${styles.option} ${index === highlighted ? styles.active : ''} ${item.disabled ? styles.disabled : ''}`}
                      onMouseMove={() => setActive(index)}
                      onClick={() => !item.disabled && item.run()}
                    >
                      <span className={styles.label}>{item.id === 'switch-language' ? withLangSpan(item.label, otherLocale) : item.label}</span>
                      {item.meta && <span className={styles.meta}>{item.meta}</span>}
                    </div>
                  );
                })}
              </div>
            ),
        )}
      </div>
    </div>
  );
}
