'use client';
// Keyboard-shortcuts help dialog: the shortcuts of spec §9 (single-key shortcuts never fire inside
// text fields). Texts come from the dictionary (`shortcuts`); the key caps are literal.
import { Modal } from 'antd';
import { useT } from '@/client/i18n';
import styles from './Sidebar.module.scss';

export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT().shortcuts;
  const shortcuts: [string, string][] = [
    ['⌘K / Ctrl+K', t.openPalette],
    ['N', t.newTask],
    ['/', t.focusSearch],
    ['Esc', t.closePanel],
    ['1–9', t.switchBoard],
    [t.gThenF, t.goFocus],
    ['⌘Z', t.undo],
    ['⌘⇧Z / Ctrl+Y', t.redo],
    ['?', t.help],
  ];
  return (
    <Modal open={open} title={t.title} footer={null} onCancel={onClose}>
      <dl className={styles.shortcuts}>
        {shortcuts.map(([keys, what]) => (
          <div key={keys} className={styles.shortcutRow}>
            <dt>
              <kbd className={styles.kbd}>{keys}</kbd>
            </dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
      <p className={styles.shortcutNote}>{t.note}</p>
    </Modal>
  );
}
