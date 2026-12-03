// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/client/i18n';
import { DeleteAccountDialog, deleteErrorMessage } from '@/components/Sidebar/DeleteAccountDialog';
import { en, zhTW } from '@/lib/i18n/messages';
import { stubBrowserApis } from '../helpers/dom';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

type Reply = { data: unknown; error: { code?: string; status?: number } | null };
const h = vi.hoisted(() => ({
  accounts: { data: [] as unknown, error: null } as Reply,
  deleteReply: { data: { success: true }, error: null } as Reply,
}));
const listAccounts = vi.fn(async () => h.accounts);
const deleteUser = vi.fn<(body: { password?: string }) => Promise<Reply>>(async () => h.deleteReply);
vi.mock('@/client/authClient', () => ({
  listAccounts: () => listAccounts(),
  deleteUser: (body: { password?: string }) => deleteUser(body),
}));
const hardNavigate = vi.fn();
vi.mock('@/client/navigate', () => ({ hardNavigate: (url: string) => hardNavigate(url) }));

beforeEach(() => {
  stubBrowserApis();
  h.accounts = { data: [{ providerId: 'credential' }], error: null };
  h.deleteReply = { data: { success: true }, error: null };
  listAccounts.mockClear();
  deleteUser.mockClear();
  hardNavigate.mockClear();
});
afterEach(() => cleanup());

const onClose = vi.fn();
const open = () => render(<DeleteAccountDialog open onClose={onClose} />);
const deleteButton = () => screen.getByRole('button', { name: '永久刪除帳號' }) as HTMLButtonElement;

describe('DeleteAccountDialog', () => {
  it('explains what goes and links to the full export', async () => {
    open();
    expect(await screen.findByText(/帳號、所有看板與任務都會立即永久刪除，無法復原/)).toBeTruthy();
    expect(screen.getByRole('link', { name: '先下載全部資料' }).getAttribute('href')).toBe('/api/export');
  });

  it('with a password: the button stays off until one is typed, then deletes and leaves for /login', async () => {
    open();
    const input = await screen.findByLabelText('輸入密碼確認');
    expect(deleteButton().disabled).toBe(true);
    fireEvent.change(input, { target: { value: 'correct-horse' } });
    fireEvent.click(deleteButton());
    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith('/login'));
    expect(deleteUser).toHaveBeenCalledWith({ password: 'correct-horse' });
  });

  it('without a password (GitHub/Google only): typing 刪除 confirms and no password is sent', async () => {
    h.accounts = { data: [{ providerId: 'github' }], error: null };
    open();
    const input = await screen.findByLabelText('輸入「刪除」確認');
    fireEvent.change(input, { target: { value: '刪' } });
    expect(deleteButton().disabled).toBe(true);
    fireEvent.change(input, { target: { value: '刪除' } });
    fireEvent.click(deleteButton());
    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith('/login'));
    expect(deleteUser).toHaveBeenCalledWith({});
  });

  it('shows the error and stays when the server refuses', async () => {
    h.deleteReply = { data: null, error: { code: 'INVALID_PASSWORD', status: 400 } };
    open();
    fireEvent.change(await screen.findByLabelText('輸入密碼確認'), { target: { value: 'nope-nope' } });
    fireEvent.click(deleteButton());
    expect(await screen.findByText('密碼不正確')).toBeTruthy();
    expect(hardNavigate).not.toHaveBeenCalled();
  });

  it('says so when the account details cannot be loaded', async () => {
    h.accounts = { data: null, error: { status: 500 } };
    open();
    expect(await screen.findByText('無法載入帳號資訊，請稍後再試')).toBeTruthy();
    expect(deleteButton().disabled).toBe(true);
  });
});

describe('DeleteAccountDialog in English', () => {
  const openEn = () =>
    render(
      <I18nProvider locale="en">
        <DeleteAccountDialog open onClose={onClose} />
      </I18nProvider>,
    );

  it('titles, button and the password prompt are English', async () => {
    openEn();
    expect(await screen.findByRole('dialog', { name: 'Delete account' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Download all my data first' }).getAttribute('href')).toBe('/api/export');
    expect(await screen.findByLabelText('Enter your password to confirm')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Delete account permanently' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('without a password the confirmation word is delete (not 刪除)', async () => {
    h.accounts = { data: [{ providerId: 'github' }], error: null };
    openEn();
    const input = await screen.findByLabelText('Type “delete” to confirm');
    const button = () => screen.getByRole('button', { name: 'Delete account permanently' }) as HTMLButtonElement;
    fireEvent.change(input, { target: { value: '刪除' } });
    expect(button().disabled).toBe(true);
    fireEvent.change(input, { target: { value: 'delete' } });
    expect(button().disabled).toBe(false);
    fireEvent.click(button());
    await waitFor(() => expect(hardNavigate).toHaveBeenCalledWith('/login'));
    expect(deleteUser).toHaveBeenCalledWith({});
  });
});

describe('deleteErrorMessage', () => {
  it.each([
    [{ code: 'INVALID_PASSWORD' }, '密碼不正確'],
    [{ code: 'PASSWORD_REQUIRED' }, '請輸入密碼'],
    [{ code: 'SESSION_EXPIRED' }, '為了安全，請先登出再重新登入，然後再刪除帳號'],
    [{ status: 429 }, '嘗試太多次，請稍後再試'],
    [{ status: 500 }, '刪除失敗，請稍後再試'],
  ])('%j → %s', (e, msg) => expect(deleteErrorMessage(e, zhTW.deleteAccount.errors)).toBe(msg));

  it('speaks English with the en dictionary', () => {
    const t = en.deleteAccount.errors;
    expect(deleteErrorMessage({ code: 'INVALID_PASSWORD' }, t)).toBe(t.invalidPassword);
    expect(deleteErrorMessage({ status: 429 }, t)).toBe(t.tooMany);
    expect(deleteErrorMessage(null, t)).toBe(t.generic);
  });
});
