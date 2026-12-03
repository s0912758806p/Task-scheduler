'use client';
// Sidebar footer user button (avatar + name). Its popup shows the email as a plain header in
// --text-2 (not a disabled menu item: AntD's disabled grey fails the 4.5:1 contrast rule) above the
// items. All texts come from the dictionary (`userMenu`, `common`):
// - Privacy: a link to /privacy (everyone).
// - Language: a submenu with each language in its own name (LANGUAGE_NAMES), the current one
//   checked, each name in a <span lang=…> (WCAG 3.1.2); choosing one calls useSetLocale().
// - Sign out: signs out via Better Auth and does a full navigation to /login (drops this user's
//   cached data).
// - A one-click trial account (isAnonymous) shows t.common.guestName as its name (the DB keeps 訪客)
//   and the trial note instead of its placeholder email; its item is "End trial": it deletes the
//   guest account and its data (GuestBanner's endTrial) before going to /login.
// - Real accounts also get "Delete account…" (danger), which opens DeleteAccountDialog.
// The avatar is aria-hidden, so the button's visible text is just the name, matching the start of
// its aria-label (`userMenu.accountMenu(name)`).
import { Avatar, Dropdown, type MenuProps } from 'antd';
import Link from 'next/link';
import { useState } from 'react';
import { signOut } from '@/client/authClient';
import { endTrial } from '@/components/GuestBanner/GuestBanner';
import { useLocale, useSetLocale, useT } from '@/client/i18n';
import { IconCheck, IconGlobe, IconLock, IconLogout, IconTrash } from '@/components/icons';
import { htmlLang, LOCALES, type Locale } from '@/lib/i18n/locale';
import { LANGUAGE_NAMES } from '@/lib/i18n/messages';
import { DeleteAccountDialog } from './DeleteAccountDialog';
import styles from './Sidebar.module.scss';

export interface SidebarUser {
  name: string;
  email: string;
  image: string | null;
  /** One-click trial account. */
  isAnonymous?: boolean;
}

export function UserMenu({ user }: { user: SidebarUser }) {
  const { userMenu: t, common } = useT();
  const locale = useLocale();
  const setLocale = useSetLocale();
  const guest = Boolean(user.isAnonymous);
  const label = guest ? common.guestName : user.name || user.email;
  const [deleting, setDeleting] = useState(false);
  const items: MenuProps['items'] = [
    { key: 'privacy', label: <Link href="/privacy">{t.privacy}</Link>, icon: <IconLock /> },
    {
      key: 'language',
      label: t.language,
      icon: <IconGlobe />,
      children: LOCALES.map((l) => ({
        key: `lang-${l}`,
        label: <span lang={htmlLang(l)}>{LANGUAGE_NAMES[l]}</span>,
        icon: l === locale ? <IconCheck /> : <span style={{ width: 16 }} />,
      })),
    },
    { key: 'logout', label: guest ? t.endTrial : t.signOut, icon: <IconLogout /> },
    ...(guest ? [] : [{ key: 'delete', label: t.deleteAccount, icon: <IconTrash />, danger: true }]),
  ];

  const onClick: MenuProps['onClick'] = async ({ key }) => {
    if (key.startsWith('lang-')) return setLocale(key.slice('lang-'.length) as Locale);
    if (key === 'delete') return setDeleting(true);
    if (key !== 'logout') return;
    if (guest) return endTrial('/login');
    await signOut();
    // A full page load on purpose: drops this user's Redux cache and undo stack.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/login');
  };

  return (
    <>
      <Dropdown
        menu={{ items, onClick, selectedKeys: [`lang-${locale}`], triggerSubMenuAction: 'click' }}
        trigger={['click']}
        placement="topLeft"
        popupRender={(menu) => (
          <div className={styles.userPopup}>
            <div className={styles.userEmail}>{guest ? t.trialNote : user.email}</div>
            {menu}
          </div>
        )}
      >
        <button type="button" className={styles.item} aria-label={t.accountMenu(label)}>
          <Avatar size={22} src={user.image ?? undefined} className={styles.avatar} aria-hidden>
            {label.slice(0, 1).toUpperCase()}
          </Avatar>
          <span className={styles.grow}>{label}</span>
        </button>
      </Dropdown>
      {!guest && deleting && <DeleteAccountDialog open onClose={() => setDeleting(false)} />}
    </>
  );
}
