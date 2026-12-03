// Quick-add box at the top of a column (spec §9 「智慧快速新增」). The input is parsed live with
// parseQuickAdd(value, today, locale); while it yields chips they are shown with the hint
// `quickAdd.hint` (zh 「↵ 新增」). Label, placeholder and chip text follow the UI language.
// Enter → onCreate({ title, priority (default 2), tags, dueDate, status }) and the box clears; an
// empty title does nothing. The Enter that confirms an IME composition is ignored (isImeEnter,
// Safari's keyCode 229 included). Esc clears (and prevents its default, so it does not also close
// the detail panel).
import { useState } from 'react';
import { useLocale, useT } from '@/client/i18n';
import { IconPlus } from '@/components/icons';
import { isImeEnter } from '@/lib/ime';
import { parseQuickAdd } from '@/lib/quickAddParser';
import type { Priority, TaskStatus } from '@/lib/types';
import styles from './QuickAdd.module.scss';

export interface QuickAddInput {
  title: string;
  priority: Priority;
  tags: string[];
  dueDate: string | null;
  status: TaskStatus;
}

export interface QuickAddProps {
  status: TaskStatus;
  /** Column name, for the input's accessible label `quickAdd.ariaLabel(column)` (zh 「快速新增到<欄名>」). */
  label: string;
  today: string;
  onCreate: (input: QuickAddInput) => void;
}

export function QuickAdd({ status, label, today, onCreate }: QuickAddProps) {
  const t = useT();
  const locale = useLocale();
  const [value, setValue] = useState('');
  const parsed = value ? parseQuickAdd(value, today, locale) : null;

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      e.preventDefault(); // this Esc is the input's: it must not also close the detail panel
      setValue('');
      return;
    }
    if (e.key !== 'Enter' || isImeEnter(e) || !parsed?.title) return;
    e.preventDefault();
    onCreate({
      title: parsed.title,
      priority: parsed.priority ?? 2,
      tags: parsed.tags,
      dueDate: parsed.dueDate,
      status,
    });
    setValue('');
  }

  return (
    <div className={styles.box}>
      <label className={styles.row}>
        <IconPlus size={14} />
        <input
          className={styles.input}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label={t.quickAdd.ariaLabel(label)}
          placeholder={t.quickAdd.placeholder}
          enterKeyHint="done"
        />
      </label>
      {parsed && parsed.chips.length > 0 && (
        <div className={styles.chips}>
          {parsed.chips.map((chip) => (
            <span key={chip} className={styles.chip}>
              {chip}
            </span>
          ))}
          <span className={styles.hint}>{t.quickAdd.hint}</span>
        </div>
      )}
    </div>
  );
}
