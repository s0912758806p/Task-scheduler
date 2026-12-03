// One board card (spec §9 「卡片」 and 「卡片狀態」). Presentational: the column wraps it in a
// Draggable and passes `dragging`. All texts come from the dictionary (useT: `taskCard`, `priority`;
// dates via lib/dates with useLocale) — the zh wording is quoted below, the en one is in messages/en.ts.
// - Top row: batch checkbox (batch mode only), priority dot (role img 「優先級 X」; text label only
//   for 緊急 / 高 on open cards), and the 「→」 button that advances the status: aria-label
//   「開始處理：<標題>」 (todo), 「標記完成：<標題>」 (in-progress), 「重新開啟：<標題>」 (done). No 「→」
//   on a blocked card or in batch mode.
// - Title button: opens the detail panel (onOpen); in batch mode it toggles the check instead.
// - Meta line: relative due date (overdue → danger bold, due today → warn bold), subtask mini
//   progress, 「等待 N 個前置任務」 with a lock (warn), tags. A done card shows only
//   「完成於 M月D日」 (local day of completedAt) and its title is text-3 with a line-through.
// - States: selected (detail open) → accent border + 3px accent-soft ring; checked → accent border;
//   dragging → rotate 2° + the spec's drag shadow.
import { useLocale, useT } from '@/client/i18n';
import { IconArrowRight, IconCalendar, IconCheck, IconLock } from '@/components/icons';
import { formatMonthDay, relativeDue, todayISO } from '@/lib/dates';
import { priorityName } from '@/lib/i18n/messages';
import type { Task } from '@/lib/types';
import styles from './TaskCard.module.scss';

export interface TaskCardProps {
  task: Task;
  blocked: boolean;
  /** The open prerequisites keeping the task blocked. */
  blockers: Task[];
  today: string;
  /** The task is open in the detail panel. */
  selected: boolean;
  batchMode: boolean;
  checked: boolean;
  dragging?: boolean;
  onOpen: (task: Task) => void;
  onAdvance: (task: Task) => void;
  onToggleCheck: (task: Task) => void;
}

export function TaskCard({
  task,
  blocked,
  blockers,
  today,
  selected,
  batchMode,
  checked,
  dragging = false,
  onOpen,
  onAdvance,
  onToggleCheck,
}: TaskCardProps) {
  const t = useT();
  const locale = useLocale();
  const advanceLabel = {
    todo: t.taskCard.advanceTodo,
    'in-progress': t.taskCard.advanceInProgress,
    done: t.taskCard.advanceDone,
  }[task.status];
  const done = task.status === 'done';
  const overdue = !done && task.dueDate !== null && task.dueDate < today;
  const dueToday = !done && task.dueDate === today;
  const subsDone = task.subtasks.filter((s) => s.done).length;
  const showLabel = !done && task.priority <= 1;

  const className = [
    styles.card,
    selected && styles.selected,
    batchMode && checked && styles.checked,
    dragging && styles.dragging,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <article className={className}>
      <div className={styles.top}>
        {batchMode && (
          <label className={styles.checkHit}>
            <input
              type="checkbox"
              className={styles.check}
              checked={checked}
              onChange={() => onToggleCheck(task)}
              aria-label={t.taskCard.select(task.title)}
            />
          </label>
        )}
        <span
          role="img"
          aria-label={t.priority.label(priorityName(t, task.priority))}
          className={`${styles.dot} ${styles[`p${task.priority}`]}`}
        />
        {showLabel && (
          <span className={task.priority === 0 ? styles.labelUrgent : styles.labelHigh}>
            {priorityName(t, task.priority)}
          </span>
        )}
        <span className={styles.spacer} />
        {!blocked && !batchMode && (
          <button
            type="button"
            className={styles.advance}
            aria-label={t.taskCard.advanceAria(advanceLabel, task.title)}
            title={advanceLabel}
            onClick={() => onAdvance(task)}
          >
            <IconArrowRight size={14} />
          </button>
        )}
      </div>

      <button
        type="button"
        className={done ? `${styles.title} ${styles.titleDone}` : styles.title}
        onClick={() => (batchMode ? onToggleCheck(task) : onOpen(task))}
      >
        {task.title}
      </button>

      <div className={styles.meta}>
        {done ? (
          <span className={styles.doneAt}>
            <IconCheck size={13} />
            {task.completedAt
              ? t.taskCard.completedOn(formatMonthDay(todayISO(new Date(task.completedAt)), locale))
              : t.taskCard.completed}
          </span>
        ) : (
          <>
            {task.dueDate !== null && (
              <span className={overdue ? styles.overdue : dueToday ? styles.dueToday : styles.metaItem}>
                <IconCalendar size={13} />
                {relativeDue(task.dueDate, today, locale)}
              </span>
            )}
            {task.subtasks.length > 0 && (
              <span className={styles.metaItem}>
                <span className={styles.bar} aria-hidden="true">
                  <span
                    className={subsDone === task.subtasks.length ? styles.barFillDone : styles.barFill}
                    style={{ width: `${Math.round((subsDone / task.subtasks.length) * 100)}%` }}
                  />
                </span>
                {`${subsDone}/${task.subtasks.length}`}
              </span>
            )}
            {blocked && (
              <span className={styles.blocked}>
                <IconLock size={13} />
                {t.taskCard.waiting(blockers.length)}
              </span>
            )}
            {task.tags.length > 0 && <span>{task.tags.map((t) => `#${t}`).join('  ')}</span>}
          </>
        )}
      </div>
    </article>
  );
}
