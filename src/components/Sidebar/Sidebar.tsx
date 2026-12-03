'use client';
// Left sidebar (spec §9 layout, 232px). All text comes from the dictionary (useT: sidebar / theme),
// so it follows the UI language; the names below are the zh-TW wording.
// Logo, ⌘K search button (opens the command palette via
// uiSlice), 今日焦點 (Today) with a badge = overdue + due-today open tasks across all boards
// (taskQueries.focusGroups, today from useToday so it rolls over at midnight), the board list with open-task counts (from the task cache; the
// server's openCount until tasks load), 新增看板, and the footer: theme toggle (淺色 → 深色 →
// 跟隨系統), 匯入／匯出 (opens the DataMenu dialog on any page: 匯出全部資料 needs no board) and 到期提醒 (shows 開啟 / 已開啟 from
// the shared useNotifications result AppShell passes in as `reminders`; 此瀏覽器不支援通知 when unsupported), 快捷鍵 help, and the user menu (登出).
// 快捷鍵 dispatches setShortcutsOpen(true); the dialog itself is mounted once by AppShell.
// The current page comes from usePathname(); following a link closes the mobile drawer.
// Deleting the board being viewed sends you to /focus.
import { Modal } from 'antd';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { useDeleteBoardMutation, useGetBoardsQuery, useGetTasksQuery } from '@/client/api';
import { useT } from '@/client/i18n';
import { useAppDispatch } from '@/client/store';
import { useThemePreference } from '@/client/theme';
import { useToday } from '@/client/useToday';
import { setDataMenuOpen, setPaletteOpen, setShortcutsOpen, setSidebarOpen } from '@/client/uiSlice';
import type { Notifications } from '@/client/useNotifications';
import {
  IconBell,
  IconFocus,
  IconKeyboard,
  IconLogo,
  IconMonitor,
  IconMoon,
  IconPlus,
  IconSearch,
  IconSun,
  IconTransfer,
} from '@/components/icons';
import { focusGroups, indexById } from '@/lib/taskQueries';
import { nextTheme } from '@/lib/theme';
import type { Board } from '@/lib/types';
import { BoardItem } from './BoardItem';
import { NewBoardModal } from './NewBoardModal';
import styles from './Sidebar.module.scss';
import { UserMenu, type SidebarUser } from './UserMenu';

const THEME_ICON = { light: IconSun, dark: IconMoon, system: IconMonitor };

export function Sidebar({ user, reminders }: { user: SidebarUser; reminders: Notifications }) {
  const t = useT();
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const { pref, setPref } = useThemePreference();
  const { data: boards = [] } = useGetBoardsQuery();
  const { data: tasks } = useGetTasksQuery();
  const [deleteBoard] = useDeleteBoardMutation();
  const [modal, modalHolder] = Modal.useModal();
  const today = useToday();
  const [creating, setCreating] = useState(false);

  const { openByBoard, focusCount } = useMemo(() => {
    if (!tasks) return { openByBoard: null, focusCount: 0 };
    const open = new Map<string, number>();
    for (const task of tasks) if (task.status !== 'done') open.set(task.boardId, (open.get(task.boardId) ?? 0) + 1);
    const groups = focusGroups(tasks, indexById(tasks), today);
    return { openByBoard: open, focusCount: groups.overdue.length + groups.today.length };
  }, [tasks, today]);

  const closeDrawer = () => dispatch(setSidebarOpen(false));

  function confirmDelete(board: Board) {
    void modal.confirm({
      title: t.sidebar.deleteBoard,
      content: t.sidebar.deleteBoardConfirm(board.name),
      okText: t.sidebar.delete,
      okButtonProps: { danger: true },
      cancelText: t.common.cancel,
      onOk: async () => {
        const ok = await deleteBoard(board.id)
          .unwrap()
          .then(
            () => true,
            () => false, // the API layer already showed the error (e.g. the LAST_BOARD dictionary text)
          );
        if (ok && pathname === `/b/${board.id}`) router.push('/focus');
      },
    });
  }

  const ThemeIcon = THEME_ICON[pref];

  return (
    <nav className={styles.sidebar} aria-label={t.sidebar.ariaLabel}>
      <div className={styles.brand}>
        <IconLogo size={20} />
        <span>{t.common.appName}</span>
      </div>

      <button type="button" className={`${styles.item} ${styles.search}`} onClick={() => dispatch(setPaletteOpen(true))}>
        <IconSearch />
        <span className={styles.grow}>{t.sidebar.search}</span>
        <kbd className={styles.kbd}>⌘K</kbd>
      </button>

      <Link
        href="/focus"
        className={styles.item}
        aria-current={pathname === '/focus' ? 'page' : undefined}
        onClick={closeDrawer}
      >
        <IconFocus />
        <span className={styles.grow}>{t.sidebar.focus}</span>
        {focusCount > 0 && <span className={styles.badge}>{focusCount}</span>}
      </Link>

      <div className={styles.sectionTitle}>{t.sidebar.boards}</div>
      <ul className={styles.boards}>
        {boards.map((board) => (
          <BoardItem
            key={board.id}
            board={board}
            count={openByBoard ? (openByBoard.get(board.id) ?? 0) : board.openCount}
            active={pathname === `/b/${board.id}`}
            onNavigate={closeDrawer}
            onDelete={() => confirmDelete(board)}
          />
        ))}
      </ul>
      <button type="button" className={styles.item} onClick={() => setCreating(true)}>
        <IconPlus />
        <span className={styles.grow}>{t.sidebar.newBoard}</span>
      </button>

      <div className={styles.footer}>
        <button
          type="button"
          className={styles.item}
          aria-label={t.sidebar.themeAria(t.theme[pref])}
          title={t.sidebar.themeTitle}
          onClick={() => setPref(nextTheme(pref))}
        >
          <ThemeIcon />
          <span className={styles.grow}>{t.theme[pref]}</span>
        </button>
        <button
          type="button"
          className={styles.item}
          onClick={() => dispatch(setDataMenuOpen(true))}
        >
          <IconTransfer />
          <span className={styles.grow}>{t.sidebar.importExport}</span>
        </button>
        <button
          type="button"
          className={styles.item}
          disabled={reminders.permission === 'unsupported' || reminders.permission === 'denied' || reminders.permission === 'granted'}
          title={reminders.permission === 'denied' ? t.sidebar.remindersBlocked : undefined}
          onClick={() => void reminders.enable()}
        >
          <IconBell />
          {reminders.permission === 'unsupported' ? (
            <span className={styles.grow}>{t.sidebar.remindersUnsupported}</span>
          ) : (
            <>
              <span className={styles.grow}>{t.sidebar.reminders}</span>
              <span className={styles.status}>{reminders.permission === 'granted' ? t.sidebar.remindersOn : t.sidebar.remindersEnable}</span>
            </>
          )}
        </button>
        <button type="button" className={styles.item} onClick={() => dispatch(setShortcutsOpen(true))}>
          <IconKeyboard />
          <span className={styles.grow}>{t.sidebar.shortcuts}</span>
          <kbd className={styles.kbd}>?</kbd>
        </button>
        <UserMenu user={user} />
      </div>

      <NewBoardModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(board) => {
          setCreating(false);
          closeDrawer();
          router.push(`/b/${board.id}`);
        }}
      />
      {modalHolder}
    </nav>
  );
}
