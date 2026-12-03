'use client';
// Sidebar footer user button (avatar + name). Its popup shows the email as a plain header in
// --text-2 (not a disabled menu item: AntD's disabled grey fails the 4.5:1 contrast rule) above the
// 登出 item, which signs out via Better Auth and does a full navigation to /login (drops this
// user's cached data). A one-click trial account (isAnonymous) shows 「試用帳號 · 24 小時後刪除」
// instead of its placeholder email, and its item is 「結束試用」: it deletes the guest account and
// its data (GuestBanner's endTrial) before going to /login.
import { Avatar, Dropdown, type MenuProps } from 'antd';
import { signOut } from '@/client/authClient';
import { endTrial } from '@/components/GuestBanner/GuestBanner';
import { IconLogout } from '@/components/icons';
import styles from './Sidebar.module.scss';

export interface SidebarUser {
  name: string;
  email: string;
  image: string | null;
  /** One-click trial account. */
  isAnonymous?: boolean;
}

export function UserMenu({ user }: { user: SidebarUser }) {
  const label = user.name || user.email;
  const guest = Boolean(user.isAnonymous);
  const items: MenuProps['items'] = [{ key: 'logout', label: guest ? '結束試用' : '登出', icon: <IconLogout /> }];

  const onClick: MenuProps['onClick'] = async ({ key }) => {
    if (key !== 'logout') return;
    if (guest) return endTrial('/login');
    await signOut();
    // A full page load on purpose: drops this user's Redux cache and undo stack.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign('/login');
  };

  return (
    <Dropdown
      menu={{ items, onClick }}
      trigger={['click']}
      placement="topLeft"
      popupRender={(menu) => (
        <div className={styles.userPopup}>
          <div className={styles.userEmail}>{guest ? '試用帳號 · 24 小時後刪除' : user.email}</div>
          {menu}
        </div>
      )}
    >
      <button type="button" className={styles.item} aria-label={`${label} 的帳號選單`}>
        <Avatar size={22} src={user.image ?? undefined} className={styles.avatar}>
          {label.slice(0, 1).toUpperCase()}
        </Avatar>
        <span className={styles.grow}>{label}</span>
      </button>
    </Dropdown>
  );
}
