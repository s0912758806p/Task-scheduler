'use client';
// Import / export dialog (spec §7; texts: dictionary `dataMenu`), mounted once by AppShell and opened through uiSlice.dataMenuOpen by
// the Sidebar button and the command palette action (one implementation). Works on the board in the
// URL (/b/<id>); on /focus there is no current board and both board buttons are disabled.
// - Export board: GET /api/boards/:id/export → blob → object URL → <a download>, named by the server's
//   Content-Disposition (RFC 5987 filename* preferred, then filename), else board-YYYY-MM-DD.json.
//   The object URL is revoked in a later task (setTimeout 0), after the download has started. A
//   failed request toasts the dictionary text for the response's error code (errorMessage).
// - Export all data (always enabled): GET /api/export, downloaded the same way
//   (task-scheduler-YYYY-MM-DD.json) — every board and the account in one file.
// - Import: pick a .json file → confirm (`confirmContent(board)`: it replaces that board's tasks, undo with ⌘Z)
//   → POST /api/boards/:id/import with the browser time zone. One undo command: undo = batch restore
//   `replaced` then batch delete `imported`; redo = batch delete `replaced` then batch restore
//   `imported` (the file is gone, so the request is never replayed). Toast `imported(n)` with
//   Undo; undo label `undoLabel(board)`; warnings open a Modal.info list, each worded from the dictionary by
//   t.importWarnings[code](row, limit) (the server sends { code, row, limit? }). Errors (400/413/…)
//   are toasted by the API layer, worded by code (errorMessage); a file that is not JSON toasts `invalidJson`; a network failure toasts `errors.network`.
import { Modal } from 'antd';
import { usePathname } from 'next/navigation';
import { useRef } from 'react';
import { errorMessage, useBatchTasksMutation, useGetBoardsQuery, useImportBoardMutation } from '@/client/api';
import { useT } from '@/client/i18n';
import { useAppDispatch, useAppSelector } from '@/client/store';
import { setDataMenuOpen } from '@/client/uiSlice';
import { useUndo } from '@/client/undo';
import { todayISO } from '@/lib/dates';
import styles from './DataMenu.module.scss';

/** File name from a Content-Disposition header: filename*=UTF-8''… first, then filename="…". */
export function downloadName(header: string | null): string | null {
  if (!header) return null;
  const star = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
  if (star) {
    try {
      return decodeURIComponent(star.trim());
    } catch {
      // fall through to the plain filename
    }
  }
  return /filename="([^"]+)"/i.exec(header)?.[1] ?? null;
}

export function DataMenu() {
  const open = useAppSelector((s) => s.ui.dataMenuOpen);
  const t = useT();
  const dispatch = useAppDispatch();
  const pathname = usePathname();
  const { data: boards = [] } = useGetBoardsQuery();
  const [importBoard] = useImportBoardMutation();
  const [batchTasks] = useBatchTasksMutation();
  const { push, showToast } = useUndo();
  const [modal, modalHolder] = Modal.useModal();
  const fileInput = useRef<HTMLInputElement>(null);

  const boardId = /^\/b\/([^/]+)/.exec(pathname ?? '')?.[1] ?? null;
  const board = boards.find((b) => b.id === boardId) ?? null;
  const close = () => dispatch(setDataMenuOpen(false));

  /** GET `url` and save the response as a file (name from Content-Disposition, else `fallback`). */
  async function download(url: string, fallback: string) {
    close();
    try {
      const res = await fetch(url);
      if (res.status === 401) {
        // A full page load on purpose, as in the API layer's 401 handling.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign('/login?next=' + encodeURIComponent(window.location.pathname + window.location.search));
        return;
      }
      if (!res.ok) {
        showToast(errorMessage({ status: res.status, data: await res.json().catch(() => undefined) }, t));
        return;
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = downloadName(res.headers.get('Content-Disposition')) ?? fallback;
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Not synchronously: some browsers start the download after click() returns.
      setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
    } catch {
      showToast(t.errors.network);
    }
  }

  function pickFile() {
    fileInput.current?.click(); // inside the click handler: browsers require the user gesture
    close();
  }

  async function runImport(target: { id: string; name: string }, file: unknown) {
    let result;
    try {
      result = await importBoard({
        boardId: target.id,
        file,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      }).unwrap();
    } catch {
      return; // already toasted by the API layer
    }
    const { imported, replaced, warnings } = result;
    const batch = async (ids: string[], op: 'delete' | 'restore') => {
      if (ids.length > 0) await batchTasks({ ids, op }).unwrap();
    };
    push({
      label: t.dataMenu.undoLabel(target.name),
      undo: async () => {
        await batch(replaced, 'restore');
        await batch(imported, 'delete');
      },
      redo: async () => {
        await batch(replaced, 'delete');
        await batch(imported, 'restore');
      },
    });
    showToast(t.dataMenu.imported(imported.length), true);
    if (warnings.length > 0) {
      modal.info({
        title: t.dataMenu.warningsTitle,
        content: (
          <ul className={styles.warnings}>
            {warnings.map((w, i) => (
              <li key={i}>{t.importWarnings[w.code](w.row, w.limit)}</li>
            ))}
          </ul>
        ),
        okText: t.dataMenu.warningsOk,
      });
    }
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    input.value = ''; // picking the same file again must fire change again
    if (!file || !board) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(await file.text());
    } catch {
      showToast(t.dataMenu.invalidJson);
      return;
    }
    const target = { id: board.id, name: board.name };
    modal.confirm({
      title: t.dataMenu.confirmTitle,
      content: t.dataMenu.confirmContent(target.name),
      okText: t.dataMenu.confirmOk,
      cancelText: t.common.cancel,
      onOk: () => runImport(target, parsed),
    });
  }

  return (
    <>
      <Modal open={open} title={t.dataMenu.title} footer={null} onCancel={close}>
        <p className={styles.note}>{board ? t.dataMenu.currentBoard(board.name) : t.dataMenu.noBoard}</p>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.action}
            disabled={!board}
            onClick={() => board && void download(`/api/boards/${board.id}/export`, `board-${todayISO()}.json`)}
          >
            {t.dataMenu.exportBoard}
          </button>
          <button type="button" className={styles.action} disabled={!board} onClick={pickFile}>
            {t.dataMenu.importFile}
          </button>
        </div>
        <p className={styles.note}>{t.dataMenu.backupNote}</p>
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.action}
            onClick={() => void download('/api/export', `task-scheduler-${todayISO()}.json`)}
          >
            {t.dataMenu.exportAll}
          </button>
        </div>
      </Modal>
      <input
        ref={fileInput}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label={t.dataMenu.fileInputLabel}
        onChange={(e) => void onFile(e)}
      />
      {modalHolder}
    </>
  );
}
