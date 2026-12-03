'use client';
// Field rows of the detail panel (spec §9 「詳情欄」): 優先級 (Select, dot + 緊急/高/中/低),
// 截止日 (DatePicker; the value is a YYYY-MM-DD string both ways, read and written as a local
// calendar day by dayjs), 標籤 (Select mode="tags", suggestions = the board's tags; trimmed and
// de-duplicated with cleanTags), 前置任務 (Select mode="multiple": the board's other non-deleted
// tasks, done ones prefixed 「✓ 」; the value is only those live tasks — an id the list cannot show,
// e.g. a soft-deleted prerequisite, is not displayed and is dropped by the next change, because the
// server refuses non-live prerequisites with 400 INVALID_DEPENDENCY) and, for an existing task,
// 建立時間 (formatted with a per-call dayjs locale, never the global one). Each change goes to onChange as a partial patch; whether that is a server update or a
// draft is the panel's business.
// Labels, placeholders and the 建立時間 format come from the dictionary (`detail`, `priority`).
// Popup open/close is reported through onPopupChange so Esc closes the dropdown, not the panel.
import { DatePicker, Select } from 'antd';
import dayjs from 'dayjs';
import { useId } from 'react';
import { useLocale, useT } from '@/client/i18n';
import { priorityName } from '@/lib/i18n/messages';
import type { Priority, Task } from '@/lib/types';
import { cleanTags } from '@/lib/validation';
import styles from './TaskDetailPanel.module.scss';

export type FieldPatch = Partial<Pick<Task, 'priority' | 'dueDate' | 'tags' | 'dependsOn'>>;

export interface TaskFieldsProps {
  /** The task being edited (excluded from 前置任務); null while creating. */
  selfId: string | null;
  priority: Priority;
  dueDate: string | null;
  tags: string[];
  dependsOn: string[];
  /** Non-deleted tasks of the same board. */
  boardTasks: Task[];
  createdAt: string | null;
  onChange: (patch: FieldPatch) => void;
  onPopupChange: (key: string, open: boolean) => void;
}

const PRIORITY_VALUES: Priority[] = [0, 1, 2, 3];

export function TaskFields(props: TaskFieldsProps) {
  const { selfId, boardTasks, onChange, onPopupChange } = props;
  const t = useT();
  const locale = useLocale();
  const id = useId();

  const depOptions = boardTasks
    .filter((t) => t.id !== selfId)
    .map((t) => ({ value: t.id, label: `${t.status === 'done' ? '✓ ' : ''}${t.title}` }));
  const listed = new Set(depOptions.map((o) => o.value));
  const shownDeps = props.dependsOn.filter((d) => listed.has(d));
  const tagOptions = [...new Set(boardTasks.flatMap((t) => t.tags))]
    .sort((a, b) => a.localeCompare(b))
    .map((t) => ({ value: t, label: t }));

  return (
    <div className={styles.fields}>
      <div className={styles.row}>
        <span className={styles.label} id={`${id}-priority`}>
          {t.detail.priority}
        </span>
        <Select
          className={styles.control}
          aria-labelledby={`${id}-priority`}
          value={props.priority}
          onChange={(priority: Priority) => onChange({ priority })}
          onOpenChange={(open) => onPopupChange('priority', open)}
          options={PRIORITY_VALUES.map((p) => ({
            value: p,
            label: (
              <span className={styles.priorityOption}>
                <span className={`${styles.dot} ${styles[`p${p}`]}`} aria-hidden="true" />
                {priorityName(t, p)}
              </span>
            ),
          }))}
        />
      </div>

      <div className={styles.row}>
        <span className={styles.label} id={`${id}-due`}>
          {t.detail.dueDate}
        </span>
        <DatePicker
          className={styles.control}
          aria-labelledby={`${id}-due`}
          placeholder={t.detail.pickDate}
          value={props.dueDate ? dayjs(props.dueDate) : null}
          onChange={(d) => onChange({ dueDate: d ? d.format('YYYY-MM-DD') : null })}
          onOpenChange={(open) => onPopupChange('due', open)}
        />
      </div>

      <div className={styles.row}>
        <span className={styles.label} id={`${id}-tags`}>
          {t.detail.tags}
        </span>
        <Select
          className={styles.control}
          aria-labelledby={`${id}-tags`}
          mode="tags"
          placeholder={t.detail.addTag}
          value={props.tags}
          options={tagOptions}
          tokenSeparators={[',', '\uFF0C']} // ASCII and full-width comma, whichever the IME types
          onChange={(tags: string[]) => onChange({ tags: cleanTags(tags) })}
          onOpenChange={(open) => onPopupChange('tags', open)}
        />
      </div>

      <div className={styles.row}>
        <span className={styles.label} id={`${id}-deps`}>
          {t.detail.prerequisites}
        </span>
        <Select
          className={styles.control}
          aria-labelledby={`${id}-deps`}
          mode="multiple"
          placeholder={depOptions.length === 0 ? t.detail.noOtherTasks : t.detail.pickPrerequisites}
          value={shownDeps}
          options={depOptions}
          optionFilterProp="label"
          virtual={false}
          onChange={(dependsOn: string[]) => onChange({ dependsOn })}
          onOpenChange={(open) => onPopupChange('deps', open)}
        />
      </div>

      {props.createdAt && (
        <div className={styles.row}>
          <span className={styles.label}>{t.detail.createdAt}</span>
          <span className={styles.value}>{dayjs(props.createdAt).locale(locale === 'en' ? 'en' : 'zh-tw').format(t.detail.createdAtFormat)}</span>
        </div>
      )}
    </div>
  );
}
