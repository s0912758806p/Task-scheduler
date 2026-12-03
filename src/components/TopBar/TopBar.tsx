'use client';
// Board top bar (spec §9 「頂列」). Left: board name (h1) and 「N 項任務 · M 項進行中」.
// All texts come from the dictionary (`topBar`, `status`; zh quoted here).
// Right, normal mode: 篩選 (AntD Popover with FilterPanel; open state = uiSlice.filterOpen, so the
// `/` shortcut can open it with setFilterOpen(true) — the popover is destroyed on hide and its
// search input [data-search-input] autofocuses on every open; the button shows how many popover
// filters are set), 排序：手動／優先級／截止日 (uiSlice.sort), 選取 (toggleBatch), 復原 / 重做
// (useUndo; disabled when that side is empty) and 新增任務 (onNewTask).
// Phones (< 768px, useMediaQuery): the heading becomes 「☰ 看板名稱▾ ↶ ↷ 🔍」 — ☰ and the board name open
// the sidebar drawer (setSidebarOpen), 復原 / 重做 move up into this row so the toolbar below keeps
// 篩選 / 排序 / 選取 on one line at 375px, 🔍 opens the ⌘K palette; 新增任務 is left to BoardView's FAB.
// Batch mode: 「已選 N 筆」 + 移至待處理 / 移至進行中 / 移至已完成 / 刪除 (disabled with nothing
// selected; onBatchMove / onBatchDelete) + 取消 (toggleBatch, which clears the selection).
import { Dropdown, Popover } from 'antd';
import { useT } from '@/client/i18n';
import { useAppDispatch, useAppSelector } from '@/client/store';
import { setFilterOpen, setPaletteOpen, setSidebarOpen, setSort, toggleBatch } from '@/client/uiSlice';
import { MOBILE_QUERY, useMediaQuery } from '@/client/useMediaQuery';
import { useUndo } from '@/client/undo';
import { IconFilter, IconMenu, IconPlus, IconSearch, IconRedo, IconSelect, IconSort, IconUndo } from '@/components/icons';
import { popoverFilterCount } from '@/components/BoardView/filters';
import type { SortKey } from '@/lib/taskQueries';
import type { TaskStatus } from '@/lib/types';
import { FilterPanel } from './FilterPanel';
import styles from './TopBar.module.scss';

export interface TopBarProps {
  boardName: string;
  total: number;
  inProgress: number;
  /** Tags used on this board (filter options). */
  tags: string[];
  onNewTask: () => void;
  onBatchMove: (status: TaskStatus) => void;
  onBatchDelete: () => void;
}

const SORT_KEYS: SortKey[] = ['manual', 'priority', 'dueDate'];
const STATUSES: TaskStatus[] = ['todo', 'in-progress', 'done'];

export function TopBar({ boardName, total, inProgress, tags, onNewTask, onBatchMove, onBatchDelete }: TopBarProps) {
  const t = useT();
  const sortLabel: Record<SortKey, string> = {
    manual: t.topBar.sortManual,
    priority: t.topBar.sortPriority,
    dueDate: t.topBar.sortDueDate,
  };
  const dispatch = useAppDispatch();
  const filters = useAppSelector((s) => s.ui.filters);
  const sort = useAppSelector((s) => s.ui.sort);
  const filterOpen = useAppSelector((s) => s.ui.filterOpen);
  const batchMode = useAppSelector((s) => s.ui.batchMode);
  const selectedCount = useAppSelector((s) => s.ui.selectedIds.length);
  const { undo, redo, canUndo, canRedo } = useUndo();
  const activeFilters = popoverFilterCount(filters);
  const mobile = useMediaQuery(MOBILE_QUERY);

  const undoRedo = (className: string, size: number) => (
    <>
      <button
        type="button"
        className={className}
        aria-label={t.topBar.undoAria}
        disabled={!canUndo}
        onClick={() => void undo()}
      >
        <IconUndo size={size} />
      </button>
      <button
        type="button"
        className={className}
        aria-label={t.topBar.redoAria}
        disabled={!canRedo}
        onClick={() => void redo()}
      >
        <IconRedo size={size} />
      </button>
    </>
  );

  return (
    <header className={styles.bar}>
      {mobile ? (
        <div className={styles.mobileBar}>
          <button
            type="button"
            className={styles.barIcon}
            aria-label={t.topBar.openSidebar}
            onClick={() => dispatch(setSidebarOpen(true))}
          >
            <IconMenu size={20} />
          </button>
          <h1 className={styles.mobileTitle}>
            <button
              type="button"
              className={styles.boardButton}
              aria-label={t.topBar.switchBoard(boardName)}
              onClick={() => dispatch(setSidebarOpen(true))}
            >
              <span className={styles.boardName}>{boardName}</span>
              <span aria-hidden="true">▾</span>
            </button>
          </h1>
          {undoRedo(styles.barIcon, 18)}
          <button
            type="button"
            className={styles.barIcon}
            aria-label={t.topBar.searchAndCommands}
            onClick={() => dispatch(setPaletteOpen(true))}
          >
            <IconSearch size={20} />
          </button>
        </div>
      ) : (
        <div className={styles.heading}>
          <h1 className={styles.title}>{boardName}</h1>
          <p className={styles.sub}>{t.topBar.counts(total, inProgress)}</p>
        </div>
      )}

      {batchMode ? (
        <div className={styles.tools} role="toolbar" aria-label={t.topBar.batchToolbar}>
          <span className={styles.selected}>{t.topBar.selected(selectedCount)}</span>
          {STATUSES.map((status) => (
            <button
              key={status}
              type="button"
              className={styles.button}
              disabled={selectedCount === 0}
              onClick={() => onBatchMove(status)}
            >
              {t.topBar.moveTo(t.status[status])}
            </button>
          ))}
          <button
            type="button"
            className={`${styles.button} ${styles.danger}`}
            disabled={selectedCount === 0}
            onClick={onBatchDelete}
          >
            {t.topBar.delete}
          </button>
          <button type="button" className={styles.button} onClick={() => dispatch(toggleBatch())}>
            {t.topBar.cancel}
          </button>
        </div>
      ) : (
        <div className={styles.tools}>
          <Popover
            trigger="click"
            placement="bottomRight"
            open={filterOpen}
            onOpenChange={(open) => dispatch(setFilterOpen(open))}
            destroyOnHidden
            content={<FilterPanel tags={tags} />}
          >
            <button type="button" className={styles.button} aria-expanded={filterOpen}>
              <IconFilter size={15} />
              {t.topBar.filter}
              {activeFilters > 0 && <span className={styles.badge}>{activeFilters}</span>}
            </button>
          </Popover>
          <Dropdown
            trigger={['click']}
            menu={{
              items: SORT_KEYS.map((key) => ({ key, label: sortLabel[key] })),
              selectable: true,
              selectedKeys: [sort],
              onClick: ({ key }) => dispatch(setSort(key as SortKey)),
            }}
          >
            <button type="button" className={styles.button}>
              <IconSort size={15} />
              {t.topBar.sortBy(sortLabel[sort])}
            </button>
          </Dropdown>
          <button type="button" className={styles.button} onClick={() => dispatch(toggleBatch())}>
            <IconSelect size={15} />
            {t.topBar.select}
          </button>
          {!mobile && (
            <>
              <span className={styles.divider} aria-hidden="true" />
              {undoRedo(styles.iconButton, 15)}
              <button type="button" className={styles.primary} onClick={onNewTask}>
                <IconPlus size={15} />
                {t.topBar.newTask}
                <kbd className={styles.kbd}>N</kbd>
              </button>
            </>
          )}
        </div>
      )}
    </header>
  );
}
