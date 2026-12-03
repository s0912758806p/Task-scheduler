'use client';
// One board row in the sidebar: link to /b/<id> with its open-task count. Double-click the name to
// rename inline (Enter / blur saves a changed, non-empty name — the Enter that confirms an IME
// composition is ignored (isImeEnter); Esc cancels, with preventDefault so it does not also close the
// detail panel). Right-click the row or press ⋯ for the menu: rename / delete board (dictionary
// `sidebar`; the delete confirmation lives in Sidebar).
import { Dropdown, type MenuProps } from 'antd';
import Link from 'next/link';
import { useState, type KeyboardEvent } from 'react';
import { useUpdateBoardMutation } from '@/client/api';
import { useT } from '@/client/i18n';
import { IconBoard, IconMore } from '@/components/icons';
import { isImeEnter } from '@/lib/ime';
import { BOARD_NAME_MAX } from '@/lib/validation';
import type { Board } from '@/lib/types';
import styles from './Sidebar.module.scss';

export function BoardItem({
  board,
  count,
  active,
  onNavigate,
  onDelete,
}: {
  board: Board;
  count: number;
  active: boolean;
  onNavigate: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const menu: MenuProps['items'] = [
    { key: 'rename', label: t.sidebar.rename },
    { key: 'delete', label: t.sidebar.deleteBoard, danger: true },
  ];
  const [editing, setEditing] = useState(false);
  const [updateBoard] = useUpdateBoardMutation();

  const onMenu: MenuProps['onClick'] = ({ key }) => {
    if (key === 'rename') setEditing(true);
    if (key === 'delete') onDelete();
  };

  function commit(value: string) {
    setEditing(false);
    const name = value.trim();
    if (name && name !== board.name) void updateBoard({ id: board.id, name });
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' && !isImeEnter(e)) commit(e.currentTarget.value);
    if (e.key === 'Escape') {
      e.preventDefault(); // cancels the rename only, not the detail panel
      setEditing(false);
    }
  }

  return (
    <li>
      <Dropdown menu={{ items: menu, onClick: onMenu }} trigger={['contextMenu']}>
        <div className={styles.boardRow}>
          {editing ? (
            <input
              className={styles.renameInput}
              aria-label={t.sidebar.boardName}
              defaultValue={board.name}
              maxLength={BOARD_NAME_MAX}
              autoFocus
              onKeyDown={onKeyDown}
              onBlur={(e) => commit(e.currentTarget.value)}
            />
          ) : (
            <Link
              href={`/b/${board.id}`}
              className={styles.item}
              aria-current={active ? 'page' : undefined}
              onClick={onNavigate}
              onDoubleClick={(e) => {
                e.preventDefault();
                setEditing(true);
              }}
            >
              <IconBoard />
              <span className={styles.grow}>{board.name}</span>
              {count > 0 && <span className={styles.count}>{count}</span>}
            </Link>
          )}
          <Dropdown menu={{ items: menu, onClick: onMenu }} trigger={['click']}>
            <button type="button" className={styles.more} aria-label={t.sidebar.boardOptions(board.name)}>
              <IconMore />
            </button>
          </Dropdown>
        </div>
      </Dropdown>
    </li>
  );
}
