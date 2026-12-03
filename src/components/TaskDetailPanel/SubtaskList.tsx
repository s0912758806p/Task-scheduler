'use client';
// 子任務 section of the detail panel (spec §9 「詳情欄」): progress 「done / total」, one row per
// subtask (checkbox labelled with its title, 「刪除子任務：<標題>」 button) and an input
// 「新增子任務」 that adds on Enter (title cleaned like a task title; empty ignored; the Enter that
// confirms an IME composition — isImeEnter, Safari's keyCode 229 included — ignored). New ids come
// from crypto.randomUUID(). Every change hands the whole new list to onChange — the panel sends it
// as one update. Texts come from the dictionary (`detail.subtasks` … `detail.subtasksFull`).
// At SUBTASKS_MAX the input is disabled. Drag-to-reorder is deferred (spec allows it).
import { useState } from 'react';
import { useT } from '@/client/i18n';
import { IconClose, IconPlus } from '@/components/icons';
import { isImeEnter } from '@/lib/ime';
import type { Subtask } from '@/lib/types';
import { cleanTitle, SUBTASKS_MAX, TITLE_MAX } from '@/lib/validation';
import styles from './TaskDetailPanel.module.scss';

export function SubtaskList({ subtasks, onChange }: { subtasks: Subtask[]; onChange: (next: Subtask[]) => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const done = subtasks.filter((s) => s.done).length;
  const full = subtasks.length >= SUBTASKS_MAX;

  function add(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter' || isImeEnter(e) || e.metaKey || e.ctrlKey) return;
    e.preventDefault();
    const title = cleanTitle(text);
    if (!title || full) return;
    onChange([...subtasks, { id: crypto.randomUUID(), title, done: false }]);
    setText('');
  }

  return (
    <section className={styles.subtasks} aria-label={t.detail.subtasks}>
      <div className={styles.subtaskHead}>
        <span className={styles.label}>{t.detail.subtasks}</span>
        {subtasks.length > 0 && <span className={styles.count}>{`${done} / ${subtasks.length}`}</span>}
      </div>
      {subtasks.length > 0 && (
        <ul className={styles.subtaskList}>
          {subtasks.map((s) => (
            <li key={s.id} className={styles.subtask}>
              <label className={styles.subtaskLabel}>
                <input
                  type="checkbox"
                  className={styles.check}
                  checked={s.done}
                  onChange={() => onChange(subtasks.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)))}
                />
                <span className={s.done ? styles.subtaskDone : undefined}>{s.title}</span>
              </label>
              <button
                type="button"
                className={styles.subtaskDelete}
                aria-label={t.detail.deleteSubtask(s.title)}
                onClick={() => onChange(subtasks.filter((x) => x.id !== s.id))}
              >
                <IconClose size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <label className={styles.subtaskAdd}>
        <IconPlus size={14} />
        <input
          className={styles.subtaskInput}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={add}
          aria-label={t.detail.addSubtask}
          placeholder={full ? t.detail.subtasksFull(SUBTASKS_MAX) : t.detail.addSubtaskPlaceholder}
          maxLength={TITLE_MAX}
          disabled={full}
          enterKeyHint="done"
        />
      </label>
    </section>
  );
}
