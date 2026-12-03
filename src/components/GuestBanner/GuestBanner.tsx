'use client';
// Trial-account strip (spec 2026-12-03-showcase-batch1-design §1). AppShell shows it above every
// signed-in page when the user is a guest (one-click trial, user.isAnonymous):
// 「你正在使用試用帳號，資料會在 24 小時後刪除。」 + 「註冊正式帳號」. The button asks first (trial
// data is not carried over), then deletes the guest account (Better Auth deleteAnonymousUser; its
// boards and tasks go with it) and does a full load of /login?tab=signup. If the delete fails the
// session is signed out instead, so the login page still opens. Text comes from the dictionary
// (guestBanner), so the strip and its confirm dialog follow the UI language.
import { Modal } from 'antd';
import { useState } from 'react';
import { deleteAnonymousUser, signOut } from '@/client/authClient';
import { useT } from '@/client/i18n';
import { hardNavigate } from '@/client/navigate';
import styles from '@/components/LegacyImportBanner/LegacyImportBanner.module.scss';

/** Ends the trial: deletes the guest account (falls back to signing out), then loads `to`. */
export async function endTrial(to: string): Promise<void> {
  try {
    const { error } = await deleteAnonymousUser();
    if (error) await signOut();
  } catch {
    await signOut().catch(() => undefined);
  }
  hardNavigate(to);
}

export function GuestBanner() {
  const t = useT();
  const [modal, modalHolder] = Modal.useModal();
  const [leaving, setLeaving] = useState(false);

  function register() {
    void modal.confirm({
      title: t.guestBanner.register,
      content: t.guestBanner.confirmContent,
      okText: t.guestBanner.ok,
      cancelText: t.guestBanner.cancel,
      onOk: async () => {
        setLeaving(true);
        await endTrial('/login?tab=signup');
      },
    });
  }

  return (
    <div className={styles.banner} role="region" aria-label={t.guestBanner.label}>
      {modalHolder}
      <span className={styles.text}>{t.guestBanner.text}</span>
      <span className={styles.actions}>
        <button type="button" className={styles.primary} disabled={leaving} onClick={register}>
          {t.guestBanner.register}
        </button>
      </span>
    </div>
  );
}
