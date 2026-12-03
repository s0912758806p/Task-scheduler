'use client';
// 刪除帳號 dialog, opened from the sidebar user menu (never for a trial account: that one has
// 「結束試用」). It says everything goes at once and for good, links 「先下載全部資料」 to
// GET /api/export (a plain download link), and asks for a confirmation that depends on the account:
// - with a password (a 'credential' account in listAccounts()): 「輸入密碼確認」, sent as
//   deleteUser({ password }) — the server refuses to delete such an account without it;
// - GitHub/Google only: type 「刪除」 (「輸入「刪除」確認」), sent as deleteUser({}) — the server
//   then needs a session under a day old (SESSION_EXPIRED otherwise).
// 永久刪除帳號 stays disabled until the confirmation is filled in. Success → full navigation to
// /login (the session is gone); a refusal shows deleteErrorMessage() (dictionary text, `deleteAccount.errors`) under the field. If the
// account list cannot be loaded the dialog says so and cannot delete.
import { Input, Modal } from 'antd';
import { useEffect, useState } from 'react';
import { deleteUser, listAccounts } from '@/client/authClient';
import { useT } from '@/client/i18n';
import { hardNavigate } from '@/client/navigate';
import type { Messages } from '@/lib/i18n/messages';
import styles from './DeleteAccountDialog.module.scss';

const CONFIRM_WORD = '刪除';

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

  const ready = mode === 'password' ? value.length > 0 : mode === 'word' && value.trim() === CONFIRM_WORD;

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

  const label = mode === 'password' ? '輸入密碼確認' : `輸入「${CONFIRM_WORD}」確認`;

  return (
    <Modal
      open={open}
      title="刪除帳號"
      onCancel={onClose}
      okText="永久刪除帳號"
      cancelText="取消"
      okButtonProps={{ danger: true, disabled: !ready, loading: busy }}
      onOk={() => void submit()}
      destroyOnHidden
    >
      <p className={styles.text}>刪除後，你的帳號、所有看板與任務都會立即永久刪除，無法復原。</p>
      <p className={styles.text}>
        <a href="/api/export" download>
          先下載全部資料
        </a>
        ，之後可以匯入到新帳號的看板。
      </p>
      {mode === 'unavailable' && <p className={styles.error}>無法載入帳號資訊，請稍後再試</p>}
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
