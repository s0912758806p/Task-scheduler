'use client';
// Delete-account dialog (texts: dictionary `deleteAccount`), opened from the sidebar user menu
// (never for a trial account: that one has "End trial"). It says everything goes at once and for
// good, links "Download all my data first" to
// GET /api/export (a plain download link), and asks for a confirmation that depends on the account:
// - with a password (a 'credential' account in listAccounts()): a password field, sent as
//   deleteUser({ password }) — the server refuses to delete such an account without it;
// - GitHub/Google only: type the confirmation word (`deleteAccount.confirmWord`: 刪除 in zh-TW,
//   delete in en; compared trimmed and case-insensitively), sent as deleteUser({}) — the server
//   then needs a session under a day old (SESSION_EXPIRED otherwise).
// The final button stays disabled until the confirmation is filled in. Success → full navigation to
// /login (the session is gone); a refusal shows deleteErrorMessage() (dictionary text, `deleteAccount.errors`) under the field. If the
// account list cannot be loaded the dialog says so and cannot delete.
import { Input, Modal } from 'antd';
import { useEffect, useState } from 'react';
import { deleteUser, listAccounts } from '@/client/authClient';
import { useT } from '@/client/i18n';
import { hardNavigate } from '@/client/navigate';
import type { Messages } from '@/lib/i18n/messages';
import styles from './DeleteAccountDialog.module.scss';

/** Message for a refused /delete-user call. */
export function deleteErrorMessage(
  error: { code?: string; status?: number } | null,
  t: Messages['deleteAccount']['errors'],
): string {
  if (error?.code === 'INVALID_PASSWORD') return t.invalidPassword;
  if (error?.code === 'PASSWORD_REQUIRED') return t.passwordRequired;
  if (error?.code === 'SESSION_EXPIRED') return t.sessionExpired;
  if (error?.status === 429) return t.tooMany;
  return t.generic;
}

type Mode = 'loading' | 'password' | 'word' | 'unavailable';

export function DeleteAccountDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const [mode, setMode] = useState<Mode>('loading');
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Mounted fresh for every opening (UserMenu renders it only while open), so state starts clean.
  useEffect(() => {
    if (!open) return;
    let live = true;
    void listAccounts().then(
      ({ data, error: failed }) => {
        if (!live) return;
        if (failed || !Array.isArray(data)) return setMode('unavailable');
        setMode(data.some((a: { providerId?: string }) => a.providerId === 'credential') ? 'password' : 'word');
      },
      () => live && setMode('unavailable'),
    );
    return () => {
      live = false;
    };
  }, [open]);

  const ready = mode === 'password' ? value.length > 0 : mode === 'word' && value.trim().toLowerCase() === t.deleteAccount.confirmWord;

  async function submit() {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { error: refused } = await deleteUser(mode === 'password' ? { password: value } : {});
      if (refused) {
        setError(deleteErrorMessage(refused, t.deleteAccount.errors));
        return;
      }
      hardNavigate('/login');
    } catch {
      setError(deleteErrorMessage(null, t.deleteAccount.errors));
    } finally {
      setBusy(false);
    }
  }

  const label =
    mode === 'password' ? t.deleteAccount.confirmPassword : t.deleteAccount.confirmWordLabel(t.deleteAccount.confirmWord);

  return (
    <Modal
      open={open}
      title={t.deleteAccount.title}
      onCancel={onClose}
      okText={t.deleteAccount.ok}
      cancelText={t.common.cancel}
      okButtonProps={{ danger: true, disabled: !ready, loading: busy }}
      onOk={() => void submit()}
      destroyOnHidden
    >
      <p className={styles.text}>{t.deleteAccount.body}</p>
      <p className={styles.text}>
        <a href="/api/export" download>
          {t.deleteAccount.download}
        </a>
        {t.deleteAccount.afterDownload}
      </p>
      {mode === 'unavailable' && <p className={styles.error}>{t.deleteAccount.unavailable}</p>}
      {(mode === 'password' || mode === 'word') && (
        <label className={styles.field}>
          <span className={styles.label}>{label}</span>
          {mode === 'password' ? (
            <Input.Password
              aria-label={label}
              autoComplete="current-password"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onPressEnter={() => void submit()}
            />
          ) : (
            <Input
              aria-label={label}
              autoComplete="off"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onPressEnter={() => void submit()}
            />
          )}
        </label>
      )}
      {error && (
        <p className={styles.error} role="alert">
          {error}
        </p>
      )}
    </Modal>
  );
}
