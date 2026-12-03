'use client';
// Bottom toast (spec §6.4/§9): shows the current useUndo() toast (text already worded by its
// producer) with an Undo button (dictionary `undo.undo`; zh 「復原」). Undo undoes the command the toast was shown for (offered only while it is still the top of the
// undo stack); ✕ closes it. Auto-hide (6 s) and replacement are
// handled by the toaster. The live region stays mounted so screen readers announce each toast.
import { useT } from '@/client/i18n';
import { useUndo } from '@/client/undo';
import { IconClose } from '@/components/icons';
import styles from './UndoToast.module.scss';

export function UndoToast() {
  const t = useT().undo;
  const { toast, undoToast, hideToast } = useUndo();
  return (
    <div className={styles.region} role="status" aria-live="polite">
      {toast && (
        <div className={styles.toast}>
          <span className={styles.text}>{toast.text}</span>
          {toast.undoable && (
            <button
              type="button"
              className={styles.action}
              onClick={() => void undoToast()}
            >
              {t.undo}
            </button>
          )}
          <button type="button" className={styles.close} aria-label={t.dismiss} onClick={hideToast}>
            <IconClose size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
