'use client';
// New-board dialog (dictionary `sidebar`): name input (1–60 chars after trimming); Create / Enter creates the board and calls
// onCreated with it (the Enter that confirms an IME composition is ignored: isImeEnter). Errors are
// toasted by the API layer and leave the dialog open.
import { Input, Modal } from 'antd';
import { useState } from 'react';
import { useCreateBoardMutation } from '@/client/api';
import { useT } from '@/client/i18n';
import { isImeEnter } from '@/lib/ime';
import { BOARD_NAME_MAX } from '@/lib/validation';
import type { Board } from '@/lib/types';

export function NewBoardModal({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (board: Board) => void;
}) {
  const t = useT();
  const [name, setName] = useState('');
  const [createBoard, { isLoading }] = useCreateBoardMutation();
  const trimmed = name.trim();

  async function submit() {
    if (!trimmed || isLoading) return;
    try {
      const board = await createBoard({ name: trimmed }).unwrap();
      setName('');
      onCreated(board);
    } catch {
      // already toasted
    }
  }

  return (
    <Modal
      open={open}
      title={t.sidebar.newBoard}
      okText={t.sidebar.create}
      cancelText={t.common.cancel}
      okButtonProps={{ disabled: !trimmed }}
      confirmLoading={isLoading}
      onOk={() => void submit()}
      onCancel={() => {
        setName('');
        onClose();
      }}
      destroyOnHidden
    >
      <Input
        aria-label={t.sidebar.boardName}
        placeholder={t.sidebar.boardName}
        value={name}
        maxLength={BOARD_NAME_MAX}
        autoFocus
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !isImeEnter(e)) void submit();
        }}
      />
    </Modal>
  );
}
