'use client';
// Content of the top bar's 篩選 popover (texts from the dictionary section `filters`): 優先級, 到期範圍, 標籤 (the board's tags, all must match),
// 搜尋 (title, description and tags). Every field writes uiSlice.filters through setFilters; 清除
// resets them with clearFilters. The search input carries aria-label 「搜尋任務」 and the
// `data-search-input` attribute and takes focus when the panel mounts (the popover is destroyed on
// hide, so every open focuses it — see TopBar / uiSlice.setFilterOpen).
import { Input, Select } from 'antd';
import { useT } from '@/client/i18n';
import { useAppDispatch, useAppSelector } from '@/client/store';
import { clearFilters, setFilters } from '@/client/uiSlice';
import type { TaskFilters } from '@/lib/taskQueries';
import type { Priority } from '@/lib/types';
import styles from './TopBar.module.scss';

export function FilterPanel({ tags }: { tags: string[] }) {
  const t = useT();
  const priorityOptions = [
    { value: 'all', label: t.filters.all },
    { value: 0, label: t.priority.urgent },
    { value: 1, label: t.priority.high },
    { value: 2, label: t.priority.medium },
    { value: 3, label: t.priority.low },
  ];
  const dueOptions: { value: TaskFilters['dueRange']; label: string }[] = [
    { value: 'all', label: t.filters.all },
    { value: 'overdue', label: t.filters.overdue },
    { value: 'today', label: t.filters.today },
    { value: 'week', label: t.filters.week },
    { value: 'future', label: t.filters.future },
  ];
  const dispatch = useAppDispatch();
  const filters = useAppSelector((s) => s.ui.filters);

  return (
    <div className={styles.filterPanel}>
      <label className={styles.field}>
        <span className={styles.fieldLabel}>{t.filters.search}</span>
        <Input
          aria-label={t.filters.searchAria}
          data-search-input=""
          autoFocus
          allowClear
          placeholder={t.filters.searchPlaceholder}
          value={filters.search}
          onChange={(e) => dispatch(setFilters({ search: e.target.value }))}
        />
      </label>
      <div className={styles.field}>
        <span className={styles.fieldLabel} id="filter-priority">
          {t.filters.priority}
        </span>
        <Select
          aria-labelledby="filter-priority"
          options={priorityOptions}
          value={filters.priority ?? 'all'}
          onChange={(v: Priority | 'all') => dispatch(setFilters({ priority: v === 'all' ? null : v }))}
        />
      </div>
      <div className={styles.field}>
        <span className={styles.fieldLabel} id="filter-due">
          {t.filters.dueRange}
        </span>
        <Select
          aria-labelledby="filter-due"
          options={dueOptions}
          value={filters.dueRange}
          onChange={(v) => dispatch(setFilters({ dueRange: v }))}
        />
      </div>
      <div className={styles.field}>
        <span className={styles.fieldLabel} id="filter-tags">
          {t.filters.tags}
        </span>
        <Select
          aria-labelledby="filter-tags"
          mode="multiple"
          allowClear
          placeholder={tags.length === 0 ? t.filters.noTags : t.filters.pickTags}
          options={tags.map((t) => ({ value: t, label: `#${t}` }))}
          value={filters.tags}
          onChange={(v: string[]) => dispatch(setFilters({ tags: v }))}
        />
      </div>
      <button type="button" className={styles.clearFilters} onClick={() => dispatch(clearFilters())}>
        {t.filters.clear}
      </button>
    </div>
  );
}
